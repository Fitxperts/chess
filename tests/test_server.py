"""Сервер: /health, главная с CSP, счётчики, защита приёма событий."""

import json
import threading
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

import pytest

import serve

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def srv(tmp_path):
    app = serve.App(ROOT, tmp_path)
    server = serve.make_server('127.0.0.1', 0, app)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    yield f'http://127.0.0.1:{server.server_address[1]}', app
    server.shutdown()
    server.server_close()


def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def post(url, body: bytes, headers=None):
    req = urllib.request.Request(url, data=body, method='POST', headers=headers or {'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def test_health_is_json_and_ready(srv):
    base, _ = srv
    code, h, body = get(base + '/health')
    assert code == 200 and h['Content-Type'].startswith('application/json')
    data = json.loads(body)
    assert data['status'] == 'ok' and data['ready'] is True
    assert data['link'].startswith('https://') and data['metrics'] == 'ok'


def test_home_has_security_headers_and_gzip(srv):
    base, _ = srv
    code, h, body = get(base + '/')
    assert code == 200 and h['Content-Type'].startswith('text/html')
    assert b'</html>' in body
    csp = h['Content-Security-Policy']
    assert 'frame-ancestors https://web.telegram.org' in csp and "'unsafe-inline'" not in csp.split('script-src')[1].split(';')[0]
    assert h['X-Content-Type-Options'] == 'nosniff'
    code, h, gz = get(base + '/', {'Accept-Encoding': 'gzip'})
    assert h.get('Content-Encoding') == 'gzip' and len(gz) < len(body)


def test_every_inline_script_is_allowed_by_csp():
    html = (ROOT / 'index.html').read_bytes()
    csp = serve.build_csp(html)
    hashes = serve.inline_script_hashes(html)
    assert hashes and all(x in csp for x in hashes)
    # скрипты с атрибутами (кроме src) хешем не покрываются — их быть не должно
    import re
    for tag in re.findall(rb'<script[^>]*>', html):
        assert tag == b'<script>' or b' src=' in tag, tag


def test_unknown_path_404(srv):
    base, _ = srv
    assert get(base + '/etc/passwd')[0] == 404
    assert get(base + '/../serve.py')[0] == 404


def test_hit_counts_and_metrics_have_only_numbers(srv):
    base, _ = srv
    uid = 'abcDEF123_-xyz'
    assert post(base + '/api/hit', json.dumps({'e': 'open', 'u': uid, 'first': True}).encode())[0] == 204
    assert post(base + '/api/hit', json.dumps({'e': 'color', 'u': uid}).encode())[0] == 204
    assert post(base + '/api/hit', json.dumps({'e': 'game', 'u': 'other-device-1'}).encode())[0] == 204
    code, _, body = get(base + '/metrics')
    m = json.loads(body)
    assert code == 200
    assert m['opens_total'] == 1 and m['drills_total'] == 1 and m['games_total'] == 1
    assert m['devices_total'] == 1 and m['devices_7d'] == 2
    for k, v in m.items():
        assert k == 'measured_at' or isinstance(v, int), k
    assert uid.encode() not in body and b'127.0.0.1' not in body


@pytest.mark.parametrize('body', [
    b'not json', b'[]', b'{"e":"open"}', b'{"e":"hack","u":"abcdefgh12"}', b'{"e":"open","u":"<script>"}',
    b'{"e":"open","u":"a"}', b'{"e":"constructor","u":"abcdefgh12"}', b'[' * 600, b'{"e":NaN,"u":"abcdefgh12"}',
    '{"e":"open","u":"абвгдежзик"}'.encode(),
])
def test_hit_rejects_garbage(srv, body):
    base, app = srv
    code, _ = post(base + '/api/hit', body)
    assert code in (400, 413)
    assert app.metrics.snapshot()['opens_total'] == 0


def test_hit_rate_limited(srv):
    base, _ = srv
    body = json.dumps({'e': 'open', 'u': 'abcdefgh12'}).encode()
    codes = [post(base + '/api/hit', body)[0] for _ in range(serve.RATE_PER_MIN + 3)]
    assert codes.count(204) == serve.RATE_PER_MIN and codes[-1] == 429


def test_client_ip_trusts_xff_only_from_proxy():
    assert serve.client_ip('172.17.0.5', '1.2.3.4, 5.6.7.8') == '5.6.7.8'
    assert serve.client_ip('8.8.8.8', '1.2.3.4') == '8.8.8.8'


def test_metrics_persist_and_survive_broken_file(tmp_path):
    p = tmp_path / 'metrics.json'
    m = serve.Metrics(p)
    m.hit('open', 'abcdefgh12', True)
    assert m.flush() and p.exists()
    m2 = serve.Metrics(p)
    assert m2.snapshot()['opens_total'] == 1 and m2.snapshot()['devices_total'] == 1
    p.write_text('')
    assert serve.Metrics(p).snapshot()['opens_total'] == 0
    p.write_text('{"totals": {"open": "x", "game": 5}, "days": [], "uids": {"2026-01-01": 7}}')
    m3 = serve.Metrics(p)
    assert m3.snapshot()['games_total'] == 5 and m3.snapshot()['opens_total'] == 0
    p.write_text('{broken')
    m4 = serve.Metrics(p)
    assert m4.error == 'load' and m4.snapshot()['opens_total'] == 0


def test_old_days_and_device_hashes_are_dropped(tmp_path):
    m = serve.Metrics(None)
    old = date(2026, 1, 1)
    m.hit('open', 'abcdefgh12', False, today=old)
    m.hit('open', 'abcdefgh13', False, today=old + timedelta(days=serve.KEEP_DAYS + 1))
    assert old.isoformat() not in m.days and old.isoformat() not in m.uids
    snap = m.snapshot(today=old + timedelta(days=serve.KEEP_DAYS + 1))
    assert snap['opens_7d'] == 1 and snap['opens_total'] == 2


def test_missing_page_gives_503_but_health_answers(tmp_path):
    app = serve.App(tmp_path, tmp_path)
    assert app.ready is False
    server = serve.make_server('127.0.0.1', 0, app)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        base = f'http://127.0.0.1:{server.server_address[1]}'
        assert get(base + '/')[0] == 503
        assert json.loads(get(base + '/health')[2])['ready'] is False
    finally:
        server.shutdown()
        server.server_close()


def test_broken_file_is_kept_aside_not_overwritten(tmp_path):
    p = tmp_path / 'metrics.json'
    p.write_text('{"totals":{"open":5}')
    m = serve.Metrics(p)
    assert m.error == 'load' and m.snapshot()['opens_total'] == 0
    bad = list(tmp_path.glob('metrics.json.bad-*'))
    assert len(bad) == 1 and bad[0].read_text() == '{"totals":{"open":5}'
    m.hit('open', 'abcdefgh12', True)
    assert m.flush() and m.error == 'load'  # владелец видит в /health, что старые числа отложены


def test_one_address_cannot_inflate_devices(srv):
    base, app = srv
    for i in range(serve.NEW_UIDS_PER_IP_DAY + 15):
        post(base + '/api/hit', json.dumps({'e': 'open', 'u': f'device-{i:05d}', 'first': True}).encode())
    snap = app.metrics.snapshot()
    assert snap['devices_total'] == serve.NEW_UIDS_PER_IP_DAY
    assert snap['devices_7d'] == serve.NEW_UIDS_PER_IP_DAY
    assert snap['opens_total'] == serve.NEW_UIDS_PER_IP_DAY + 15
    # уже известное устройство продолжает считаться
    post(base + '/api/hit', json.dumps({'e': 'open', 'u': 'device-00000'}).encode())
    assert app.metrics.snapshot()['devices_7d'] == serve.NEW_UIDS_PER_IP_DAY


def test_repeated_first_flag_counts_device_once():
    m = serve.Metrics(None)
    for _ in range(5):
        m.hit('open', 'same-device-1', True)
    assert m.snapshot()['devices_total'] == 1


def test_rate_limit_survives_many_addresses():
    rl = serve.RateLimit(2)
    assert rl.allow('1.1.1.1', 0) and rl.allow('1.1.1.1', 0) and not rl.allow('1.1.1.1', 0)
    for i in range(serve.MAX_KEYS + 10):
        rl.allow(f'10.{i // 65536}.{i // 256 % 256}.{i % 256}', 1)
    assert len(rl.hits) <= serve.MAX_KEYS
    rl.allow('1.1.1.1', 2)  # вытеснен как самый старый — это допустимо, но память ограничена


def test_ipv6_limited_by_64_network():
    a = serve.ip_key('2001:db8:1:2::1')
    b = serve.ip_key('2001:db8:1:2:ffff::9')
    assert a == b and serve.ip_key('2001:db8:1:3::1') != a


def test_post_without_length_is_411(srv):
    base, _ = srv
    import http.client
    host, port = base.replace('http://', '').split(':')
    c = http.client.HTTPConnection(host, int(port), timeout=5)
    c.putrequest('POST', '/api/hit')
    c.putheader('Transfer-Encoding', 'chunked')
    c.endheaders()
    assert c.getresponse().status == 411
    c.close()


def test_pwa_files_served_with_types(srv):
    base, _ = srv
    for path, ctype in [('/manifest.webmanifest', 'application/manifest+json'), ('/sw.js', 'text/javascript'),
                        ('/icon.svg', 'image/svg+xml'), ('/icon-192.png', 'image/png'), ('/icon-512.png', 'image/png'), ('/icon-maskable.png', 'image/png'),
                        ('/og.png', 'image/png'), ('/robots.txt', 'text/plain')]:
        code, h, body = get(base + path)
        assert code == 200 and h['Content-Type'].startswith(ctype) and body, path
    assert json.loads(get(base + '/manifest.webmanifest')[2])['start_url'].startswith('/')


def test_stockfish_served_from_own_server(srv):
    base, _ = srv
    for path, ctype in (('/stockfish/stockfish.wasm.js', 'text/javascript'), ('/stockfish/stockfish.js', 'text/javascript'),
                        ('/stockfish/stockfish.wasm', 'application/wasm'), ('/stockfish/Copying.txt', 'text/plain'),
                        ('/stockfish/SOURCE.txt', 'text/plain')):
        code, h, body = get(base + path)
        assert code == 200 and h['Content-Type'].startswith(ctype) and len(body) > 300, path
    code, h, gz = get(base + '/stockfish/stockfish.js', {'Accept-Encoding': 'gzip'})
    assert h.get('Content-Encoding') == 'gzip' and len(gz) < 600_000 and h.get('Vary') == 'Accept-Encoding'
    code, h, _ = get(base + '/icon-192.png', {'Accept-Encoding': 'gzip'})
    assert 'Content-Encoding' not in h  # PNG не пережимаем
    assert b'GNU GENERAL PUBLIC LICENSE' in get(base + '/stockfish/Copying.txt')[2]
    assert b'github.com/niklasf/stockfish.js' in get(base + '/stockfish/SOURCE.txt')[2]


def test_csp_has_no_third_party_hosts(srv):
    base, _ = srv
    csp = get(base + '/')[1]['Content-Security-Policy']
    loading = csp.replace('frame-ancestors https://web.telegram.org', '')  # кто может встроить страницу, а не что она грузит
    assert 'http' not in loading and 'blob:' not in csp and '*' not in csp


@pytest.mark.parametrize('header,ok', [('gzip', True), ('gzip, deflate, br', True), ('x-gzip', True), ('br;q=1, gzip;q=0.5', True),
                                       ('gzip;q=0', False), ('gzip; q=0.0', False), ('identity', False), ('', False), ('nogzip', False)])
def test_accepts_gzip(header, ok):
    assert serve.accepts_gzip(header) is ok


def test_no_gzip_when_refused(srv):
    base, _ = srv
    for path in ('/', '/stockfish/stockfish.js'):
        assert 'Content-Encoding' not in get(base + path, {'Accept-Encoding': 'gzip;q=0'})[1], path
