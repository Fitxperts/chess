"""Сборка: вставляет lib/chess.js в src/app.html и пишет index.html."""
from pathlib import Path

root = Path(__file__).parent
src = (root / 'src' / 'app.html').read_text(encoding='utf-8')
lib = (root / 'lib' / 'chess.js').read_text(encoding='utf-8')
out = src.replace('/*CHESSJS*/', lib.replace('</script', '<\\/script'))
(root / 'index.html').write_text(out, encoding='utf-8')
print('index.html', len(out), 'bytes')
