"""Собирает задачи по темам для каталога из открытой базы задач Lichess (CC0).

Источник: https://database.lichess.org/#puzzles — lichess_db_puzzle.csv.zst, лицензия CC0 (общественное достояние).
Запуск: python3 -I tools/build_puzzles.py путь/к/lichess_db_puzzle.csv.zst
Пишет public/puzzles/<раздел>.json. Разделы и темы должны совпадать с CATALOG в src/catalog.js
(тест tests/test_puzzles.py).

Формат строки задачи: [id, fen, ходы, рейтинг]. Первый ход — ход соперника, дальше решение
(ходы игрока на чётных местах, ответы соперника — на нечётных), как в базе Lichess.
"""

import csv
import hashlib
import heapq
import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'puzzles'

# корзины рейтинга: [нижняя граница, верхняя)
BUCKETS = [0, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2300, 9999]
PER_BUCKET = 18

Rule = tuple[str, frozenset[str], int, int]  # вид, значения, рейтинг от, рейтинг до


def T(*th: str, lo: int = 0, hi: int = 99999) -> Rule:
    """Любая из тем Lichess."""
    return ('themes', frozenset(th), lo, hi)


def O(*fam: str) -> Rule:
    """Семейство дебюта (первый тег OpeningTags) и тема opening."""
    return ('opening', frozenset(fam), 0, 99999)


SECTIONS = {
    'basics': {
        'hanging': T('hangingPiece', hi=1100),
        'firstmate': T('mateIn1', hi=1000),
        'onemove': T('oneMove', hi=900),
    },
    'tactics': {
        'fork': T('fork'), 'pin': T('pin'), 'skewer': T('skewer'),
        'discovered': T('discoveredAttack'), 'doublecheck': T('doubleCheck'),
        'deflection': T('deflection'), 'attraction': T('attraction'),
        'interference': T('interference'), 'clearance': T('clearance'),
        'capdef': T('capturingDefender'), 'trapped': T('trappedPiece'),
        'xray': T('xRayAttack'), 'intermezzo': T('intermezzo'),
        'sacrifice': T('sacrifice'), 'exposedking': T('exposedKing'),
    },
    'mate': {
        'm1': T('mateIn1'), 'm2': T('mateIn2'), 'm3': T('mateIn3'), 'm4': T('mateIn4', 'mateIn5'),
        'backrank': T('backRankMate'), 'smothered': T('smotheredMate'), 'anastasia': T('anastasiaMate'),
        'arabian': T('arabianMate'), 'hook': T('hookMate'), 'boden': T('bodenMate'),
        'doublebishop': T('doubleBishopMate'), 'dovetail': T('dovetailMate'),
        'kingside': T('kingsideAttack'), 'queenside': T('queensideAttack'),
    },
    'endgame': {
        'pawn': T('pawnEndgame'), 'rook': T('rookEndgame'), 'bishop': T('bishopEndgame'),
        'knight': T('knightEndgame'), 'queen': T('queenEndgame'), 'queenrook': T('queenRookEndgame'),
        'promotion': T('promotion'), 'advanced': T('advancedPawn'), 'under': T('underPromotion'),
        'zugzwang': T('zugzwang'),
    },
    'openings': {
        'italian': O('Italian_Game'), 'ruylopez': O('Ruy_Lopez'), 'scotch': O('Scotch_Game'),
        'kingsgambit': O('Kings_Gambit_Accepted', 'Kings_Gambit_Declined', 'Kings_Gambit'),
        'vienna': O('Vienna_Game'), 'petrov': O('Russian_Game', 'Petrovs_Defense'),
        'philidor': O('Philidor_Defense'), 'sicilian': O('Sicilian_Defense'), 'french': O('French_Defense'),
        'carokann': O('Caro-Kann_Defense'), 'scandinavian': O('Scandinavian_Defense'),
        'pirc': O('Pirc_Defense', 'Modern_Defense'), 'qgambit': O('Queens_Gambit_Declined', 'Queens_Gambit_Accepted', 'Queens_Gambit'),
        'slav': O('Slav_Defense', 'Semi-Slav_Defense'), 'kingsindian': O('Kings_Indian_Defense'),
        'london': O('Queens_Pawn_Game'), 'english': O('English_Opening'), 'englund': O('Englund_Gambit'),
    },
    'strategy': {
        'quiet': T('quietMove'), 'defensive': T('defensiveMove'), 'equality': T('equality'),
        'advantage': T('advantage'), 'crushing': T('crushing'), 'long': T('long'), 'verylong': T('veryLong'),
    },
}


def matches(rule: Rule, themes: set[str], opening: str) -> bool:
    kind, vals, _, _ = rule
    if kind == 'themes':
        return bool(vals & themes)
    return 'opening' in themes and opening in vals


def bucket(r: int) -> int:
    for i in range(len(BUCKETS) - 1):
        if BUCKETS[i] <= r < BUCKETS[i + 1]:
            return i
    return len(BUCKETS) - 2


def main(src: str):
    import zstandard  # pip install zstandard

    heaps: dict[tuple[str, str, int], list] = {}  # (раздел, тема, корзина) -> куча (оценка, id, строка)
    rules = [(sec, tid, r) for sec, topics in SECTIONS.items() for tid, r in topics.items()]
    with open(src, 'rb') as f:
        rd = csv.DictReader(io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding='utf-8'))
        for n, row in enumerate(rd):
            try:
                rating, rd_, pop, plays = int(row['Rating']), int(row['RatingDeviation']), int(row['Popularity']), int(row['NbPlays'])
            except ValueError:
                continue
            if pop < 85 or plays < 400 or rd_ > 90:
                continue
            moves = row['Moves'].split()
            if len(moves) < 2 or len(moves) > 12:
                continue
            themes = set(row['Themes'].split())
            opening = (row['OpeningTags'] or '').split(' ')[0]
            for sec, tid, rule in rules:
                if not (rule[2] <= rating < rule[3]) or not matches(rule, themes, opening):
                    continue
                key = (sec, tid, bucket(rating))
                jitter = int(hashlib.md5((row['PuzzleId'] + tid).encode()).hexdigest()[:6], 16) / 0xFFFFFF
                score = pop + min(plays, 20000) / 2000 + jitter * 4
                fen = ' '.join(row['FEN'].split()[:4])
                item = (score, row['PuzzleId'], [row['PuzzleId'], fen, row['Moves'], rating])
                h = heaps.setdefault(key, [])
                if len(h) < PER_BUCKET:
                    heapq.heappush(h, item)
                elif item > h[0]:
                    heapq.heapreplace(h, item)
            if n % 1_000_000 == 0:
                print(n, file=sys.stderr)
    OUT.mkdir(parents=True, exist_ok=True)
    for sec, topics in SECTIONS.items():
        data = {'v': 1, 'source': 'Lichess puzzle database, CC0 — https://database.lichess.org/#puzzles', 'topics': {}}
        for tid in topics:
            items = [it[2] for b in range(len(BUCKETS) - 1) for it in heaps.get((sec, tid, b), [])]
            items.sort(key=lambda x: x[3])
            data['topics'][tid] = items
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
        (OUT / f'{sec}.json').write_text(body + '\n', encoding='utf-8')
        print(sec, {k: len(v) for k, v in data['topics'].items()}, len(body), 'bytes')


if __name__ == '__main__':
    main(sys.argv[1])
