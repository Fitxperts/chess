"""Сборка: вставляет lib/chess.js, src/i18n.js, задачи «мат в 2», src/catalog.js и src/app.js в src/app.html и пишет index.html.
Затем собирает public/sw.js из src/sw.js: список файлов для работы без сети и версия — хеш их содержимого."""

import hashlib
import json
from pathlib import Path

root = Path(__file__).parent

# Что нужно приложению без сети. Путь на сайте -> файл в репозитории.
CORE = {
    '/': 'index.html',
    '/manifest.webmanifest': 'public/manifest.webmanifest',
    '/icon.svg': 'public/icon.svg',
    '/icon-192.png': 'public/icon-192.png',
    '/icon-512.png': 'public/icon-512.png',
    '/icon-maskable.png': 'public/icon-maskable.png',
    '/delete-data': 'public/delete-data.html',
    '/builtin.js': 'public/builtin.js',
}
# Тяжёлое: хранится по хешу содержимого и при обновлении страницы заново не качается.
HEAVY = {
    **{f'/fonts/{f}-wght-normal.woff2': f'public/fonts/{f}-wght-normal.woff2'
       for f in ('onest-cyrillic', 'onest-latin', 'onest-latin-ext', 'unbounded-cyrillic', 'unbounded-latin')},
    **{f'/puzzles/{s}.json': f'public/puzzles/{s}.json'
       for s in ('basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy')},
    **{f'/stockfish/{f}': f'public/stockfish/{f}' for f in ('stockfish.js', 'stockfish.wasm.js', 'stockfish.wasm')},
}
APP_JS = ('mate2solve.js', 'mate2.js', 'catalog.js', 'course.js', 'courses.js', 'school.js', 'tg.js', 'engine.js', 'board.js', 'analysis.js', 'sound.js', 'voice.js', 'pwa.js', 'transfer.js', 'app.js')


def read(*parts: str) -> str:
    return (root.joinpath(*parts)).read_text(encoding='utf-8')


def inline(js: str) -> str:
    return js.replace('</script', '<\\/script')


def build_page() -> str:
    out = read('src', 'app.html')
    out = out.replace('<!--PIECES-->', read('src', 'pieces.svg').strip())
    for marker, js in (('/*CHESSJS*/', read('lib', 'chess.js')), ('/*I18N*/', read('src', 'i18n.js')),
                       ('/*APPJS*/', ''.join(read('src', f) for f in APP_JS))):
        assert out.count(marker) == 1, marker
        out = out.replace(marker, inline(js))
    return out


def build_builtin() -> str:
    """Встроенный движок для Web Worker: правила chess.js + src/engine.js (тот же код, что на странице)."""
    return read('lib', 'chess.js') + '\n' + read('src', 'engine.js') + '\n' + read('src', 'engine-worker.js')


def digest(*rels: str) -> str:
    h = hashlib.sha256()
    for rel in rels:
        h.update(rel.encode())
        h.update(root.joinpath(rel).read_bytes())
    return h.hexdigest()[:12]


def build_sw(page_version: str) -> str:
    sw = read('src', 'sw.js')
    # serve.py входит в версию: заголовки страницы (CSP) тоже лежат в кэше
    for marker, value in (('__VERSION__', digest(*CORE.values(), 'serve.py')), ('__PAGE__', page_version),
                          ('__CORE__', json.dumps(list(CORE))), ('__HEAVY__', json.dumps({u: digest(f) for u, f in HEAVY.items()}))):
        assert sw.count(marker) == 1, marker
        sw = sw.replace(marker, value)
    return sw


if __name__ == '__main__':
    page = build_page()
    page_version = hashlib.sha256(page.encode()).hexdigest()[:12]
    assert page.count('__PAGE__') == 1
    page = page.replace('__PAGE__', page_version)
    (root / 'index.html').write_text(page, encoding='utf-8')
    (root / 'public' / 'builtin.js').write_text(build_builtin(), encoding='utf-8')
    (root / 'public' / 'sw.js').write_text(build_sw(page_version), encoding='utf-8')
    print('index.html', len(page), 'bytes')
