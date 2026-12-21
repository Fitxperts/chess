#!/usr/bin/env python3
"""Сервер «Вслепую»: отдаёт собранную страницу, /health, анонимные счётчики. Только стандартная библиотека.

- `/`             — index.html (собирается `python3 build.py`), со строгим CSP.
- `/health`       — JSON: `status`, `ready` (страница собрана и отдаётся), `link`, `metrics`.
- `/metrics`      — JSON только с числами: открытия, упражнения, партии, разные устройства.
- `POST /api/hit` — событие от страницы: {"e": "<тип>", "u": "<случайный id устройства>", "first": bool}.
                    Имён, IP и текстов не хранится; id устройства — случайная строка из браузера,
                    на диске лежат только его хеши за последние 8 дней.
"""

import gzip
import hashlib
import json
import logging
import os
import re
import signal
import threading
import time
from base64 import b64encode
from collections import OrderedDict, deque
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import ip_address
from pathlib import Path

log = logging.getLogger('chess')

ROOT = Path(__file__).resolve().parent
LINK = os.environ.get('PUBLIC_URL') or 'https://chess.fitxperts.online'

SF_CACHE = 'public, max-age=604800'  # файлы движка меняются только с версией

# Статика рядом со страницей: путь -> (файл, тип, кэш)
STATIC = {
    '/manifest.webmanifest': ('public/manifest.webmanifest', 'application/manifest+json', 'public, max-age=3600'),
    '/sw.js': ('public/sw.js', 'text/javascript; charset=utf-8', 'no-cache'),
    '/icon.svg': ('public/icon.svg', 'image/svg+xml', 'public, max-age=86400'),
    '/icon-192.png': ('public/icon-192.png', 'image/png', 'public, max-age=86400'),
    '/icon-512.png': ('public/icon-512.png', 'image/png', 'public, max-age=86400'),
    '/icon-maskable.png': ('public/icon-maskable.png', 'image/png', 'public, max-age=86400'),
    '/og.png': ('public/og.png', 'image/png', 'public, max-age=86400'),
    '/robots.txt': ('public/robots.txt', 'text/plain; charset=utf-8', 'public, max-age=3600'),
    '/delete-data': ('public/delete-data.html', 'text/html; charset=utf-8', 'no-cache'),
    '/builtin.js': ('public/builtin.js', 'text/javascript; charset=utf-8', 'no-cache'),   # встроенный движок в потоке
    # Stockfish 10 (GPL-3, исходник — public/stockfish/SOURCE.txt): свой сервер вместо CDN
    '/stockfish/stockfish.js': ('public/stockfish/stockfish.js', 'text/javascript; charset=utf-8', SF_CACHE),
    '/stockfish/stockfish.wasm.js': ('public/stockfish/stockfish.wasm.js', 'text/javascript; charset=utf-8', SF_CACHE),
    '/stockfish/stockfish.wasm': ('public/stockfish/stockfish.wasm', 'application/wasm', SF_CACHE),
    '/stockfish/Copying.txt': ('public/stockfish/Copying.txt', 'text/plain; charset=utf-8', 'public, max-age=86400'),
    '/stockfish/SOURCE.txt': ('public/stockfish/SOURCE.txt', 'text/plain; charset=utf-8', 'public, max-age=86400'),
}
# Скриншоты для окна установки (manifest.screenshots; tools/render_screens.cjs)
for _f in ('home', 'game', 'topics', 'wide'):
    STATIC[f'/screens/{_f}.png'] = (f'public/screens/{_f}.png', 'image/png', 'public, max-age=86400')
# Шрифты Onest и Unbounded (SIL OFL 1.1, public/fonts/OFL-*.txt)
for _f in ('onest-cyrillic', 'onest-latin', 'onest-latin-ext', 'unbounded-cyrillic', 'unbounded-latin'):
    STATIC[f'/fonts/{_f}-wght-normal.woff2'] = (f'public/fonts/{_f}-wght-normal.woff2', 'font/woff2', 'public, max-age=2592000')
for _f in ('OFL-Onest.txt', 'OFL-Unbounded.txt'):
    STATIC[f'/fonts/{_f}'] = (f'public/fonts/{_f}', 'text/plain; charset=utf-8', 'public, max-age=86400')
# Задачи по темам (база Lichess, CC0; сборка — tools/build_puzzles.py)
PUZZLE_SECTIONS = ('basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy')
for _sec in PUZZLE_SECTIONS:
    STATIC[f'/puzzles/{_sec}.json'] = (f'public/puzzles/{_sec}.json', 'application/json; charset=utf-8', 'public, max-age=3600')
# Сжимаем текст больше 1 КБ (Stockfish asm.js: 1,5 МБ → ~300 КБ)
GZIP_TYPES = ('text/', 'application/manifest+json', 'application/json', 'image/svg+xml', 'application/wasm')

FRAME_ANCESTORS = 'https://web.telegram.org'

EVENTS = frozenset({'open', 'color', 'diag', 'knight', 'attack', 'coords', 'memory', 'mental', 'puzzle', 'game', 'cat', 'storm', 'tg', 'install'})
DRILLS = EVENTS - {'open', 'game', 'tg', 'install'}
UID_RE = re.compile(r'[A-Za-z0-9_-]{8,40}')
DAY_RE = re.compile(r'\d{4}-\d\d-\d\d')
MAX_BODY = 512
RATE_PER_MIN = 60           # событий в минуту с одного адреса
MAX_UIDS_PER_DAY = 20_000   # потолок памяти на хеши устройств за день
NEW_UIDS_PER_IP_DAY = 20    # новых устройств в день с одного адреса — дальше накрутка не считается
MAX_KEYS = 20_000           # адресов в памяти ограничителя
METRICS_CACHE_SEC = 30
KEEP_UID_DAYS = 8
KEEP_DAYS = 60


def _read(path: Path, required: bool = True) -> bytes:
    try:
        return path.read_bytes()
    except OSError as e:
        (log.error if required else log.debug)('не прочитать %s: %s', path, e)
        return b''


def inline_script_hashes(html: bytes) -> list[str]:
    """sha256 каждого встроенного <script> без атрибутов — для CSP."""
    return ["'sha256-" + b64encode(hashlib.sha256(m.group(1)).digest()).decode() + "'"
            for m in re.finditer(rb'<script>(.*?)</script>', html, re.DOTALL)]


def build_csp(html: bytes) -> str:
    scripts = ' '.join(["'self'", *inline_script_hashes(html)])
    return '; '.join([
        "default-src 'self'",
        f'script-src {scripts}',
        "worker-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "connect-src 'self'",
        "manifest-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
        # встраивать можно только Telegram Web (Mini App открывается там в iframe); остальным — нельзя
        f'frame-ancestors {FRAME_ANCESTORS}',
    ])


def accepts_gzip(header: str) -> bool:
    """Клиент принимает gzip: есть `gzip` или `x-gzip` без `q=0`."""
    for part in header.lower().split(','):
        name, _, params = part.strip().partition(';')
        if name.strip() in ('gzip', 'x-gzip'):
            q = params.replace(' ', '')
            return not re.fullmatch(r'q=0(\.0*)?', q)
    return False


def _ints(d: object) -> dict[str, int]:
    if not isinstance(d, dict):
        return {}
    return {k: v for k, v in d.items() if k in EVENTS and type(v) is int and v >= 0}


class Metrics:
    """Анонимные счётчики. Потокобезопасно; на диск — атомарно, фоновым потоком раз в FLUSH_EVERY секунд."""

    FLUSH_EVERY = 30

    def __init__(self, path: Path | None):
        self.path = path
        self.lock = threading.Lock()
        self.dirty = False
        self.error = ''
        self.totals: dict[str, int] = {}
        self.days: dict[str, dict[str, int]] = {}
        self.uids: dict[str, set[str]] = {}
        self.devices_total = 0
        self._cache: tuple[float, dict] | None = None
        self.flush_lock = threading.Lock()
        self._load()

    def _load(self) -> None:
        if not self.path or not self.path.exists():
            return
        try:
            raw = self.path.read_text(encoding='utf-8').strip()
            data = json.loads(raw, parse_constant=lambda c: 0) if raw else {}
        except (OSError, UnicodeDecodeError, ValueError, RecursionError) as e:
            self._quarantine(f'{e}')
            return
        if not isinstance(data, dict):
            self._quarantine('не объект')
            return
        self.totals = _ints(data.get('totals'))
        days = data.get('days')
        if isinstance(days, dict):
            self.days = {k: _ints(v) for k, v in days.items() if isinstance(k, str) and DAY_RE.fullmatch(k)}
        uids = data.get('uids')
        if isinstance(uids, dict):
            self.uids = {k: {h for h in v if isinstance(h, str)} for k, v in uids.items()
                         if isinstance(k, str) and DAY_RE.fullmatch(k) and isinstance(v, list)}
        dt = data.get('devices_total')
        self.devices_total = dt if type(dt) is int and dt >= 0 else 0

    def _quarantine(self, why: str) -> None:
        """Битый файл не затираем: откладываем в metrics.json.bad-<время>, счёт начинается заново."""
        self.error = 'load'
        assert self.path
        bad = self.path.with_name(f'{self.path.name}.bad-{int(time.time())}')
        try:
            os.replace(self.path, bad)
            log.error('счётчики не прочитаны (%s), файл сохранён как %s, начинаю с нуля', why, bad.name)
        except OSError as e:
            log.error('счётчики не прочитаны (%s) и не отложены: %s', why, e)

    @staticmethod
    def _uid_hash(uid: str) -> str:
        return hashlib.sha256(('vslepuyu:' + uid).encode()).hexdigest()[:16]

    def hit(self, event: str, uid: str, first: bool, today: date | None = None, new_ok: bool = True) -> None:
        t = today or datetime.now(timezone.utc).date()
        d = t.isoformat()
        with self.lock:
            self.totals[event] = self.totals.get(event, 0) + 1
            day = self.days.setdefault(d, {})
            day[event] = day.get(event, 0) + 1
            h = self._uid_hash(uid)
            seen = self.uids.setdefault(d, set())
            known = any(h in v for v in self.uids.values())
            if not known and new_ok and len(seen) < MAX_UIDS_PER_DAY:
                seen.add(h)
                if first and event == 'open':
                    self.devices_total += 1
            elif known:
                seen.add(h)
            cut = (t - timedelta(days=KEEP_DAYS)).isoformat()
            ucut = (t - timedelta(days=KEEP_UID_DAYS)).isoformat()
            for k in [k for k in self.days if k < cut]:
                del self.days[k]
            for k in [k for k in self.uids if k < ucut]:
                del self.uids[k]
            self.dirty = True

    def is_known(self, uid: str) -> bool:
        h = self._uid_hash(uid)
        with self.lock:
            return any(h in v for v in self.uids.values())

    def cached_snapshot(self) -> dict:
        now = time.monotonic()
        cache = self._cache
        if cache and now - cache[0] < METRICS_CACHE_SEC:
            return cache[1]
        snap = self.snapshot()
        self._cache = (now, snap)
        return snap

    def snapshot(self, today: date | None = None) -> dict:
        t = today or datetime.now(timezone.utc).date()
        week = {(t - timedelta(days=i)).isoformat() for i in range(7)}
        with self.lock:
            def week_sum(keys: frozenset | set) -> int:
                return sum(v for d, ev in self.days.items() if d in week for k, v in ev.items() if k in keys)
            devices_7d: set[str] = set()
            for d, s in self.uids.items():
                if d in week:
                    devices_7d |= s
            return {
                'opens_total': self.totals.get('open', 0),
                'opens_7d': week_sum({'open'}),
                'telegram_opens_total': self.totals.get('tg', 0),
                'drills_total': sum(v for k, v in self.totals.items() if k in DRILLS),
                'drills_7d': week_sum(DRILLS),
                'games_total': self.totals.get('game', 0),
                'games_7d': week_sum({'game'}),
                'devices_total': self.devices_total,
                'devices_7d': len(devices_7d),
                'measured_at': datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
            }

    def flush(self) -> bool:
        if not self.path:
            return True
        with self.flush_lock:
            return self._flush()

    def _flush(self) -> bool:
        assert self.path
        with self.lock:
            if not self.dirty:
                return True
            data = {'totals': dict(self.totals), 'days': {k: dict(v) for k, v in self.days.items()},
                    'uids': {k: list(v) for k, v in self.uids.items()}, 'devices_total': self.devices_total}
            self.dirty = False
        tmp = self.path.with_suffix('.tmp')
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with open(tmp, 'w', encoding='utf-8') as f:
                f.write(json.dumps(data, separators=(',', ':')))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.path)
            if self.error == 'save':
                self.error = ''
            return True
        except OSError as e:
            log.error('счётчики не сохранены: %s', e)
            self.error = 'save'
            with self.lock:
                self.dirty = True
            return False


def ip_key(addr: str) -> str:
    """Ключ ограничителя: IPv6 — по сети /64 (у одного абонента их миллиарды), IPv4 — адрес целиком."""
    try:
        ip = ip_address(addr)
    except ValueError:
        return addr[:64]
    if ip.version == 6:
        return ip.exploded[:19]
    return str(ip)


class RateLimit:
    """Скользящее окно в минуту и счёт новых устройств за день; память — не больше MAX_KEYS адресов (LRU)."""

    def __init__(self, per_min: int):
        self.per_min = per_min
        self.lock = threading.Lock()
        self.hits: OrderedDict[str, deque] = OrderedDict()
        self.new_uids: OrderedDict[str, int] = OrderedDict()
        self.day = ''

    def allow(self, key: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        with self.lock:
            q = self.hits.get(key)
            if q is None:
                q = self.hits[key] = deque()
                while len(self.hits) > MAX_KEYS:
                    self.hits.popitem(last=False)
            self.hits.move_to_end(key)
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= self.per_min:
                return False
            q.append(now)
            return True

    def new_device_ok(self, key: str, day: str) -> bool:
        with self.lock:
            if day != self.day:
                self.day, self.new_uids = day, OrderedDict()
            n = self.new_uids.get(key, 0)
            self.new_uids[key] = n + 1
            self.new_uids.move_to_end(key)
            while len(self.new_uids) > MAX_KEYS:
                self.new_uids.popitem(last=False)
            return n < NEW_UIDS_PER_IP_DAY


class App:
    def __init__(self, root: Path = ROOT, data_dir: Path | None = None):
        self.root = root
        self.page = _read(root / 'index.html')
        self.page_gz = gzip.compress(self.page, 6) if self.page else b''
        self.csp = build_csp(self.page)
        self.metrics = Metrics((data_dir / 'metrics.json') if data_dir else None)
        self.limit = RateLimit(RATE_PER_MIN)
        self.static = {p: _read(root / rel, required=False) for p, (rel, _, _) in STATIC.items()}
        self.static_gz = {p: gzip.compress(b, 6) for p, b in self.static.items()
                          if len(b) > 1024 and STATIC[p][1].startswith(GZIP_TYPES)}

    @property
    def ready(self) -> bool:
        return len(self.page) > 10_000 and b'</html>' in self.page


def client_ip(peer: str, xff: str) -> str:
    """Адрес клиента: за Nginx Proxy Manager (частный адрес) — последнее звено X-Forwarded-For."""
    try:
        addr = ip_address(peer)
        trusted = addr.is_private or addr.is_loopback
    except ValueError:
        trusted = False
    if trusted and xff:
        last = xff.split(',')[-1].strip()
        if last:
            return last[:64]
    return peer


def make_handler(app: App) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = 'vslepuyu'
        sys_version = ''
        timeout = 15  # медленный клиент не держит поток вечно

        def _send(self, code: int, body: bytes, ctype: str, cache: str = 'no-store', extra: dict | None = None):
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', cache)
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
            self.send_header('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()')
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(body)

        def _json(self, code: int, payload: dict):
            self._send(code, json.dumps(payload, ensure_ascii=False).encode(), 'application/json; charset=utf-8')

        def _not_found(self):
            self._send(404, 'Не найдено'.encode(), 'text/plain; charset=utf-8')

        def do_GET(self):
            path = self.path.split('?', 1)[0]
            if path == '/health':
                self._json(200, {'status': 'ok', 'ready': app.ready, 'link': LINK, 'metrics': app.metrics.error or 'ok'})
            elif path == '/metrics':
                self._json(200, app.metrics.cached_snapshot())
            elif path in ('/', '/index.html'):
                if not app.ready:
                    self._send(503, 'Страница обновляется. Зайдите через минуту.'.encode(), 'text/plain; charset=utf-8')
                    return
                extra = {'Content-Security-Policy': app.csp, 'Vary': 'Accept-Encoding'}
                body = app.page
                if accepts_gzip(self.headers.get('Accept-Encoding', '')):
                    extra['Content-Encoding'] = 'gzip'
                    body = app.page_gz
                self._send(200, body, 'text/html; charset=utf-8', 'no-cache', extra)
            elif path in STATIC and app.static.get(path):
                _, ctype, cache = STATIC[path]
                body, extra = app.static[path], {}
                if path in app.static_gz:
                    extra['Vary'] = 'Accept-Encoding'
                    if accepts_gzip(self.headers.get('Accept-Encoding', '')):
                        body, extra['Content-Encoding'] = app.static_gz[path], 'gzip'
                self._send(200, body, ctype, cache, extra)
            else:
                self._not_found()

        def do_HEAD(self):
            self.do_GET()

        def do_POST(self):
            if self.path.split('?', 1)[0] != '/api/hit':
                self._not_found()
                return
            try:
                n = int(self.headers.get('Content-Length', ''))
            except ValueError:
                self.close_connection = True
                self._json(411, {'error': 'length required'})
                return
            if n < 0 or n > MAX_BODY:
                self.close_connection = True
                self._json(413, {'error': 'too large'})
                return
            raw = self.rfile.read(n)
            try:
                data = json.loads(raw.decode('utf-8'), parse_constant=lambda c: None)
            except (UnicodeDecodeError, ValueError, RecursionError):
                self._json(400, {'error': 'bad json'})
                return
            if not isinstance(data, dict):
                self._json(400, {'error': 'bad event'})
                return
            ev, uid = data.get('e'), data.get('u')
            if not isinstance(ev, str) or ev not in EVENTS or not isinstance(uid, str) or not UID_RE.fullmatch(uid):
                self._json(400, {'error': 'bad event'})
                return
            key = ip_key(client_ip(self.client_address[0], self.headers.get('X-Forwarded-For', '')))
            if not app.limit.allow(key):
                self._json(429, {'error': 'slow down'})
                return
            today = datetime.now(timezone.utc).date()
            new_ok = app.metrics.is_known(uid) or app.limit.new_device_ok(key, today.isoformat())
            app.metrics.hit(ev, uid, data.get('first') is True, today, new_ok)
            self._send(204, b'', 'text/plain')

        def log_message(self, format, *args):
            pass  # доступ не журналируем: адреса посетителей не храним

        def log_error(self, format, *args):
            log.warning(format, *args)

    return Handler


def make_server(host: str, port: int, app: App | None = None) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer((host, port), make_handler(app or App(ROOT, None)))
    srv.daemon_threads = True
    return srv


def main() -> None:
    logging.basicConfig(level=os.environ.get('LOG_LEVEL', 'INFO'), format='%(asctime)s %(levelname)s %(message)s')
    port = int(os.environ.get('PORT', '8241'))
    app = App(ROOT, Path(os.environ.get('DATA_DIR') or str(ROOT / 'data')))
    if not app.ready:
        log.error('index.html не собран или пуст — главная отдаёт 503')
    for host in (os.environ.get('HOST', '172.17.0.1'), '127.0.0.1'):
        try:
            srv = make_server(host, port, app)
            break
        except OSError as e:
            log.warning('не удалось занять %s:%s: %s', host, port, e)
    else:
        raise SystemExit(1)

    stop = threading.Event()

    def flusher() -> None:
        while not stop.wait(Metrics.FLUSH_EVERY):
            app.metrics.flush()

    def on_term(signum, frame) -> None:
        stop.set()
        threading.Thread(target=srv.shutdown, daemon=True).start()

    threading.Thread(target=flusher, daemon=True).start()
    token = os.environ.get('BOT_TOKEN', '').strip()
    if token:
        import tgbot
        bot = tgbot.Bot(token, LINK, ROOT / 'public' / 'puzzles')
        threading.Thread(target=bot.run, args=(stop,), daemon=True, name='bot').start()
        log.info('бот Telegram запущен')
    signal.signal(signal.SIGTERM, on_term)
    log.info('«Вслепую» слушает %s:%s', srv.server_address[0], port)
    try:
        srv.serve_forever()
    finally:
        app.metrics.flush()


if __name__ == '__main__':
    main()
