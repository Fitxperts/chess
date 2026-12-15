"""Сборка: вставляет lib/chess.js, src/i18n.js, задачи «мат в 2», src/catalog.js и src/app.js в src/app.html и пишет index.html."""

from pathlib import Path

root = Path(__file__).parent


def read(*parts: str) -> str:
    return (root.joinpath(*parts)).read_text(encoding='utf-8')


def inline(js: str) -> str:
    return js.replace('</script', '<\\/script')


out = read('src', 'app.html')
for marker, js in (('/*CHESSJS*/', read('lib', 'chess.js')), ('/*I18N*/', read('src', 'i18n.js')),
                   ('/*APPJS*/', read('src', 'mate2solve.js') + read('src', 'mate2.js') + read('src', 'catalog.js') + read('src', 'course.js') + read('src', 'tg.js') + read('src', 'app.js'))):
    assert out.count(marker) == 1, marker
    out = out.replace(marker, inline(js))
(root / 'index.html').write_text(out, encoding='utf-8')
print('index.html', len(out), 'bytes')
