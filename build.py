"""Сборка: вставляет lib/chess.js, src/i18n.js, задачи «мат в 2», src/catalog.js и src/app.js в src/app.html и пишет index.html.
Затем ставит в public/sw.js версию офлайн-кэша — хеш страницы и всех файлов, которые сервис-воркер скачивает заранее:
поменялся любой из них — у телефонов обновится весь кэш, без ручного «подними версию»."""

import hashlib
import re
from pathlib import Path

root = Path(__file__).parent


def read(*parts: str) -> str:
    return (root.joinpath(*parts)).read_text(encoding='utf-8')


def inline(js: str) -> str:
    return js.replace('</script', '<\\/script')


out = read('src', 'app.html')
for marker, js in (('/*CHESSJS*/', read('lib', 'chess.js')), ('/*I18N*/', read('src', 'i18n.js')),
                   ('/*APPJS*/', read('src', 'mate2solve.js') + read('src', 'mate2.js') + read('src', 'catalog.js') + read('src', 'course.js') + read('src', 'courses.js') + read('src', 'analysis.js') + read('src', 'tg.js') + read('src', 'pwa.js') + read('src', 'voice.js') + read('src', 'app.js'))):
    assert out.count(marker) == 1, marker
    out = out.replace(marker, inline(js))
(root / 'index.html').write_text(out, encoding='utf-8')
print('index.html', len(out), 'bytes')

# встроенный движок в отдельном потоке: chess.js + перебор (src/engine-worker.js)
worker = '/* собрано build.py из lib/chess.js и src/engine-worker.js — не править руками */\n' + read('lib', 'chess.js') + '\n' + read('src', 'engine-worker.js')
wp = root / 'public' / 'builtin.js'
if not wp.exists() or wp.read_text(encoding='utf-8') != worker:
    wp.write_text(worker, encoding='utf-8')

sw_path = root / 'public' / 'sw.js'
sw = sw_path.read_text(encoding='utf-8')
h = hashlib.sha256(out.encode('utf-8'))
for rel in sorted(p for p in (root / 'public').rglob('*') if p.is_file() and p.name != 'sw.js'):
    h.update(str(rel.relative_to(root)).encode('utf-8'))
    h.update(rel.read_bytes())
sw_new, n = re.subn(r"const CACHE = '[^']*';", f"const CACHE = 'vslepuyu-{h.hexdigest()[:12]}';", sw, count=1)
assert n == 1, 'public/sw.js: нет строки const CACHE'
if sw_new != sw:
    sw_path.write_text(sw_new, encoding='utf-8')
print('sw.js', sw_new.split("const CACHE = '")[1].split("'")[0])
