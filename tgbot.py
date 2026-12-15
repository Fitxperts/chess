"""Telegram-бот «Вслепую»: кнопка меню открывает тренажёр как Mini App, /daily — задача дня в чате.

Только стандартная библиотека. Запускается из serve.py потоком, если в .env есть BOT_TOKEN.
Ничего о людях не хранит: ни id, ни имён, ни сообщений — только отвечает на команды.
"""

import datetime as dt
import hashlib
import json
import logging
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any

log = logging.getLogger('chess.bot')

FILES = 'abcdefgh'
NAMES = {
    'ru': {'k': 'Кр', 'q': 'Ф', 'r': 'Л', 'b': 'С', 'n': 'К', 'p': ''},
    'en': {'k': 'K', 'q': 'Q', 'r': 'R', 'b': 'B', 'n': 'N', 'p': ''},
}
TEXT = {
    'ru': {
        'start': 'Шахматы без доски — в голове.\n\nКоординаты, память позиции, 5000+ задач по темам и партия с движком вслепую. Ходы голосом или текстом.\n\n/daily — задача дня прямо здесь',
        'open': 'Открыть тренажёр', 'solve': 'Решить в тренажёре', 'storm': 'Штурм: задачи на скорость',
        'white': 'Белые', 'black': 'Чёрные', 'last': 'Последний ход', 'move_w': 'Ход белых', 'move_b': 'Ход чёрных',
        'daily': 'Задача дня', 'find': 'найди лучший ход. Попробуй решить в уме, не глядя на доску.', 'answer': 'Ответ',
        'menu': 'Тренажёр', 'short': 'Тренажёр шахмат вслепую: координаты, задачи, партия с движком голосом.',
        'c_start': 'Открыть тренажёр', 'c_daily': 'Задача дня', 'c_storm': 'Штурм на скорость',
        'name': 'Вслепую — шахматы без доски',
        'desc': 'Учись играть в шахматы, не глядя на доску.\n\n♟ 9 шагов: от цвета поля до партии вслепую\n🧩 5000+ задач по темам: тактика, маты, эндшпиль, дебюты\n⚡ Штурм на скорость\n🎙 Ходы голосом или текстом\n\nБесплатно, без регистрации. Жми «Тренажёр» внизу.',
    },
    'en': {
        'start': 'Chess without a board — in your head.\n\nCoordinates, position memory, 5000+ themed puzzles and a blindfold game against an engine. Moves by voice or text.\n\n/daily — puzzle of the day right here',
        'open': 'Open the trainer', 'solve': 'Solve in the trainer', 'storm': 'Storm: puzzles against the clock',
        'white': 'White', 'black': 'Black', 'last': 'Last move', 'move_w': 'White to move', 'move_b': 'Black to move',
        'daily': 'Puzzle of the day', 'find': 'find the best move. Try to solve it in your head without a board.', 'answer': 'Answer',
        'menu': 'Trainer', 'short': 'Blindfold chess trainer: coordinates, puzzles, a voice game against an engine.',
        'c_start': 'Open the trainer', 'c_daily': 'Puzzle of the day', 'c_storm': 'Speed storm',
        'name': 'Vslepuyu — blindfold chess',
        'desc': 'Learn to play chess without looking at the board.\n\n♟ 9 steps: from square colours to a full blindfold game\n🧩 5000+ themed puzzles: tactics, mates, endgames, openings\n⚡ Speed storm\n🎙 Moves by voice or text\n\nFree, no sign-up. Tap “Trainer” below.',
    },
    'uz': {
        'start': "Taxtasiz shaxmat — xayolda.\n\nKoordinatalar, pozitsiyani eslab qolish, 5000+ mavzuli masala va dvigatel bilan ko'r-ko'rona partiya. Yurishlar ovoz yoki matn bilan.\n\n/daily — kun masalasi shu yerda",
        'open': 'Trenajyorni ochish', 'solve': 'Trenajyorda yechish', 'storm': 'Shturm: tezlikka masalalar',
        'white': 'Oqlar', 'black': 'Qoralar', 'last': 'Oxirgi yurish', 'move_w': 'Oqlar yurishi', 'move_b': 'Qoralar yurishi',
        'daily': 'Kun masalasi', 'find': "eng yaxshi yurishni top. Taxtaga qaramay, xayolda yechishga urin.", 'answer': 'Javob',
        'menu': 'Trenajyor', 'short': "Ko'r-ko'rona shaxmat trenajyori: koordinatalar, masalalar, dvigatel bilan ovozli partiya.",
        'c_start': 'Trenajyorni ochish', 'c_daily': 'Kun masalasi', 'c_storm': 'Tezlik shturmi',
        'name': "Vslepuyu — taxtasiz shaxmat",
        'desc': "Taxtaga qaramay shaxmat o'ynashni o'rgan.\n\n♟ 9 qadam: katak rangidan ko'r-ko'rona partiyagacha\n🧩 5000+ mavzuli masala: taktika, matlar, endshpil, debyutlar\n⚡ Tezlik shturmi\n🎙 Yurishlar ovoz yoki matn bilan\n\nBepul, ro'yxatdan o'tmasdan. Pastdagi «Trenajyor» tugmasini bos.",
    },
}


def lang_of(code: str | None) -> str:
    c = (code or '').lower()[:2]
    return c if c in TEXT else ('ru' if c in ('ru', 'uk', 'be', 'kk', 'ky', 'tg') else 'en')


# ---------------- позиция ----------------
def parse_fen(fen: str) -> tuple[dict[str, tuple[str, str]], str]:
    board: dict[str, tuple[str, str]] = {}
    rows, turn = fen.split()[0].split('/'), fen.split()[1]
    for ri, row in enumerate(rows):
        f = 0
        for ch in row:
            if ch.isdigit():
                f += int(ch)
                continue
            board[FILES[f] + str(8 - ri)] = ('w' if ch.isupper() else 'b', ch.lower())
            f += 1
    return board, turn


def apply_uci(board: dict[str, tuple[str, str]], uci: str) -> tuple[str, str]:
    """Делает ход на доске (рокировка, взятие на проходе, превращение). Возвращает (цвет, фигура) ходившего."""
    a, b, promo = uci[:2], uci[2:4], uci[4:5]
    color, kind = board.pop(a)
    if kind == 'k' and abs(FILES.index(a[0]) - FILES.index(b[0])) == 2:
        rank = a[1]
        rf, rt = ('h', 'f') if b[0] == 'g' else ('a', 'd')
        if rf + rank in board:
            board[rt + rank] = board.pop(rf + rank)
    if kind == 'p' and a[0] != b[0] and b not in board:
        board.pop(b[0] + a[1], None)
    board[b] = (color, promo or kind)
    return color, kind


def san_like(kind: str, a: str, b: str, capture: bool, lang: str) -> str:
    n = NAMES['ru' if lang == 'ru' else 'en'][kind]
    if kind == 'k' and abs(FILES.index(a[0]) - FILES.index(b[0])) == 2:
        return '0-0' if b[0] == 'g' else '0-0-0'
    if kind == 'p':
        return f'{a[0]}x{b}' if capture else b
    return f"{n}{'x' if capture else ''}{b}"


def piece_list(board: dict[str, tuple[str, str]], color: str, lang: str) -> str:
    order = 'kqrbnp'
    items = sorted((order.index(k), sq) for sq, (c, k) in board.items() if c == color)
    names = NAMES['ru' if lang == 'ru' else 'en']
    return ', '.join(names[order[i]] + sq for i, sq in items)


def daily_pick(puzzles_dir: Path, day: dt.date) -> tuple[str, str, list] | None:
    """Задача дня: одна на всех на дату, из «Тактики», средний уровень 900–1500."""
    try:
        data = json.loads((puzzles_dir / 'tactics.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    pool = [(tid, it) for tid, items in sorted(data.get('topics', {}).items()) for it in items if 900 <= it[3] < 1500]
    if not pool:
        return None
    k = int(hashlib.sha256(day.isoformat().encode()).hexdigest()[:8], 16) % len(pool)
    tid, it = pool[k]
    return 'tactics', tid, it


def daily_message(puzzles_dir: Path, link: str, lang: str, day: dt.date | None = None) -> tuple[str, dict] | None:
    got = daily_pick(puzzles_dir, day or dt.datetime.now(dt.timezone(dt.timedelta(hours=5))).date())  # день по Ташкенту
    if not got:
        return None
    sec, tid, (pid, fen, moves, rating) = got
    T = TEXT[lang]
    board, _ = parse_fen(fen)
    ms = moves.split()
    cap = ms[0][2:4] in board
    color, kind = apply_uci(board, ms[0])
    last = san_like(kind, ms[0][:2], ms[0][2:4], cap, lang)
    me = 'b' if color == 'w' else 'w'
    cap2 = ms[1][2:4] in board
    sol_kind = board[ms[1][:2]][1]
    sol = san_like(sol_kind, ms[1][:2], ms[1][2:4], cap2, lang)
    text = (f"<b>{T['daily']}</b> · ★{rating}\n\n"
            f"{T['white']}: <b>{piece_list(board, 'w', lang)}</b>\n"
            f"{T['black']}: <b>{piece_list(board, 'b', lang)}</b>\n\n"
            f"{T['last']}: {last}. {T['move_w'] if me == 'w' else T['move_b']} — {T['find']}\n\n"
            f"{T['answer']}: <tg-spoiler>{sol}</tg-spoiler>")
    url = f'{link}/?open=pz.{sec}.{tid}.{pid}&lang={lang}'
    kb = {'inline_keyboard': [[{'text': T['solve'], 'web_app': {'url': url}}]]}
    return text, kb


# ---------------- бот ----------------
class Bot:
    def __init__(self, token: str, link: str, puzzles_dir: Path, call: Callable[[str, dict], Any] | None = None):
        self.token, self.link, self.puzzles = token, link.rstrip('/'), puzzles_dir
        self.call = call or self._http
        self.offset = 0

    def _http(self, method: str, payload: dict) -> Any:
        req = urllib.request.Request(f'https://api.telegram.org/bot{self.token}/{method}', data=json.dumps(payload).encode(),
                                     headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=70) as r:
            body = json.loads(r.read().decode())
        if not body.get('ok'):
            raise RuntimeError(f'{method}: {body.get("description")}')
        return body.get('result')

    def setup(self) -> None:
        me = self.call('getMe', {}) or {}
        if isinstance(me, dict) and me.get('username'):
            log.info('бот: @%s', me['username'])   # ник — не секрет; по нему агенты проверяют бота
        self.call('setChatMenuButton', {'menu_button': {'type': 'web_app', 'text': TEXT['ru']['menu'], 'web_app': {'url': self.link + '/'}}})
        # права по умолчанию не нужны: бот только отвечает в личке
        for lang in ('ru', 'en', 'uz'):
            T, code = TEXT[lang], ({} if lang == 'en' else {'language_code': lang})
            self.call('setMyCommands', {'commands': [{'command': 'start', 'description': T['c_start']},
                                                     {'command': 'daily', 'description': T['c_daily']},
                                                     {'command': 'storm', 'description': T['c_storm']}], **code})
            self.call('setMyShortDescription', {'short_description': T['short'], **code})
            self.call('setMyDescription', {'description': T['desc'], **code})
            try:   # имя меняется редко и с лимитом Telegram — ошибка не мешает остальному
                self.call('setMyName', {'name': T['name'], **code})
            except (OSError, RuntimeError, urllib.error.URLError) as e:
                log.info('бот: имя не обновлено (%s): %s', lang, e)

    def handle(self, upd: dict) -> None:
        msg = upd.get('message') or {}
        chat = msg.get('chat') or {}
        text = (msg.get('text') or '').strip()
        if chat.get('type') != 'private' or not text.startswith('/'):
            return
        lang = lang_of((msg.get('from') or {}).get('language_code'))
        T = TEXT[lang]
        cmd = text.split()[0].split('@')[0].lower()
        base = f'{self.link}/?lang={lang}'
        if cmd == '/daily':
            got = daily_message(self.puzzles, self.link, lang)
            if got:
                self.call('sendMessage', {'chat_id': chat['id'], 'text': got[0], 'parse_mode': 'HTML', 'reply_markup': got[1]})
                return
        if cmd == '/storm':
            self.call('sendMessage', {'chat_id': chat['id'], 'text': T['storm'],
                                      'reply_markup': {'inline_keyboard': [[{'text': T['storm'], 'web_app': {'url': f'{self.link}/?open=storm&lang={lang}'}}]]}})
            return
        self.call('sendMessage', {'chat_id': chat['id'], 'text': T['start'],
                                  'reply_markup': {'inline_keyboard': [[{'text': T['open'], 'web_app': {'url': base}}]]}})

    def poll_once(self) -> None:
        ups = self.call('getUpdates', {'offset': self.offset, 'timeout': 50, 'allowed_updates': ['message']}) or []
        for u in ups:
            self.offset = max(self.offset, u.get('update_id', 0) + 1)
            try:
                self.handle(u)
            except Exception as e:  # noqa: BLE001 — одно сообщение не должно ронять бота
                log.warning('бот: ошибка ответа: %s', e)

    def run(self, stop: threading.Event) -> None:
        delay = 5
        while not stop.is_set():
            try:
                self.setup()
                break
            except (OSError, RuntimeError, urllib.error.URLError) as e:
                log.warning('бот: настройка не удалась: %s', e)
                stop.wait(delay)
                delay = min(300, delay * 2)
        delay = 2
        while not stop.is_set():
            try:
                self.poll_once()
                delay = 2
            except (OSError, RuntimeError, ValueError, urllib.error.URLError) as e:
                log.warning('бот: getUpdates: %s', e)
                stop.wait(delay)
                delay = min(120, delay * 2)
            time.sleep(0.05)
