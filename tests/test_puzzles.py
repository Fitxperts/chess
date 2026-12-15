"""Задачи по темам: файлы разделов совпадают с каталогом в src/catalog.js и отдаются сервером."""

import gzip
import json
import re
from pathlib import Path

from test_server import get, srv  # noqa: F401 — фикстура сервера

ROOT = Path(__file__).resolve().parent.parent
CAT = (ROOT / 'src' / 'catalog.js').read_text(encoding='utf-8')
SECTIONS = ('basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy')
FEN = re.compile(r'^[pnbrqkPNBRQK1-8/]+ [wb] [KQkq-]+ [a-h1-8-]+$')
UCI = re.compile(r'^[a-h][1-8][a-h][1-8][qrbn]?$')


def catalog_topics():
    out = {}
    for sec in SECTIONS:
        body = CAT[CAT.index(f"{{id:'{sec}', title:"):]
        body = body[body.index('topics:['):body.index(']}')]
        out[sec] = {m.group(1): 'gen:' in m.group(0) for m in re.finditer(r"\{id:'([a-z0-9-]+)'(, gen:'\w+')?", body)}
    return out


def test_every_catalog_topic_has_puzzles():
    for sec, topics in catalog_topics().items():
        data = json.loads((ROOT / 'public' / 'puzzles' / f'{sec}.json').read_text(encoding='utf-8'))
        assert 'CC0' in data['source']
        for tid, gen in topics.items():
            if gen:
                continue
            items = data['topics'].get(tid)
            assert items and len(items) >= 40, (sec, tid)
            ids = set()
            for pid, fen, moves, rating in items:
                assert re.fullmatch(r'[A-Za-z0-9_-]{1,20}', pid) and pid not in ids
                ids.add(pid)
                assert FEN.match(fen), fen
                ms = moves.split()
                assert 2 <= len(ms) <= 12 and all(UCI.match(m) for m in ms), moves
                assert 100 <= rating <= 3500
            assert [x[3] for x in items] == sorted(x[3] for x in items), 'отсортированы по рейтингу'


def test_server_serves_sections(srv):  # noqa: F811
    base, _ = srv
    for sec in SECTIONS:
        code, headers, body = get(f'{base}/puzzles/{sec}.json', {'Accept-Encoding': 'gzip'})
        assert code == 200 and headers['Content-Type'].startswith('application/json')
        assert headers.get('Content-Encoding') == 'gzip'
        assert json.loads(gzip.decompress(body))['topics']
    assert get(f'{base}/puzzles/../serve.py')[0] == 404
    assert get(f'{base}/puzzles/nope.json')[0] == 404
