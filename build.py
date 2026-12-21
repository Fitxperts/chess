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
    **{f'/fonts/{f}-wght-normal.woff2': f'public/fonts/{f}-wght-normal.woff2'
       for f in ('onest-cyrillic', 'onest-latin', 'onest-latin-ext', 'unbounded-cyrillic', 'unbounded-latin')},
}
EXTRA = {f'/puzzles/{s}.json': f'public/puzzles/{s}.json'
         for s in ('basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy')}
ENGINE = ('public/stockfish/stockfish.js', 'public/stockfish/stockfish.wasm.js', 'public/stockfish/stockfish.wasm')
APP_JS = ('mate2solve.js', 'mate2.js', 'catalog.js', 'course.js', 'school.js', 'tg.js', 'engine.js', 'board.js', 'analysis.js', 'sound.js', 'voice.js', 'pwa.js', 'app.js')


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


def build_sw() -> str:
    h = hashlib.sha256()
    for rel in [*CORE.values(), *EXTRA.values(), *ENGINE]:
        h.update(rel.encode())
        h.update(root.joinpath(rel).read_bytes())
    sw = read('src', 'sw.js')
    for marker, value in (('__VERSION__', h.hexdigest()[:12]), ('__CORE__', json.dumps(list(CORE))), ('__EXTRA__', json.dumps(list(EXTRA)))):
        assert sw.count(marker) == 1, marker
        sw = sw.replace(marker, value)
    return sw


if __name__ == '__main__':
    page = build_page()
    (root / 'index.html').write_text(page, encoding='utf-8')
    (root / 'public' / 'builtin.js').write_text(build_builtin(), encoding='utf-8')
    (root / 'public' / 'sw.js').write_text(build_sw(), encoding='utf-8')
    print('index.html', len(page), 'bytes')
