// Набор «мат в 2» (src/mate2.js): каждая задача — законная позиция, мата в 1 нет, заявленный ключ
// ведёт к мату на любую защиту и он единственный. Перебор здесь свой, не из src/mate2solve.js.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Chess } = require('../../lib/chess.js');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'mate2.js'), 'utf8');
const MATE2 = vm.runInNewContext(src + ';MATE2');
let bad = 0;
const fail = (i, why) => { bad++; if (bad <= 10) console.log(`  FAIL задача ${i}: ${why}`); };

function hasMate(g) { for (const m of g.moves({ verbose: true })) { g.move(m); const ok = g.in_checkmate(); g.undo(); if (ok) return true; } return false; }
function wins(g, san) {
  const k = g.move(san); if (!k) return false;
  const replies = g.moves({ verbose: true }); let ok = replies.length > 0 || g.in_checkmate();
  for (const r of replies) { if (!ok) break; g.move(r); ok = hasMate(g); g.undo(); }
  g.undo(); return ok;
}

const levels = new Map(); const seen = new Set();
MATE2.forEach(([board, key, lvl], i) => {
  if (seen.has(board)) fail(i, 'повтор позиции'); seen.add(board);
  if (!(Number.isInteger(lvl) && lvl >= 1 && lvl <= 8)) fail(i, 'уровень ' + lvl);
  levels.set(lvl, (levels.get(lvl) || 0) + 1);
  const fen = board + ' w - - 0 1';
  if (!new Chess().validate_fen(fen).valid) return fail(i, 'FEN');
  if (new Chess(board + ' b - - 0 1').in_check()) return fail(i, 'чёрные под шахом при ходе белых');
  const g = new Chess(fen);
  if ((board.match(/k/g) || []).length !== 1 || (board.match(/K/g) || []).length !== 1) return fail(i, 'короли');
  if (/^[^/]*[pP]|[pP][^/]*$/.test(board)) return fail(i, 'пешка на крайней горизонтали');
  if (g.in_check() || g.game_over()) return fail(i, 'позиция уже закончена или шах белым');
  if (hasMate(g)) return fail(i, 'есть мат в 1');
  if (!wins(g, key)) return fail(i, `ключ ${key} не ведёт к мату в 2`);
  const others = g.moves().filter(m => m !== key && wins(g, m));
  if (others.length) fail(i, 'не единственный ключ: ' + others.join(' '));
});
for (let l = 1; l <= 8; l++) if ((levels.get(l) || 0) < 30) { bad++; console.log(`  FAIL уровень ${l}: задач ${levels.get(l) || 0} < 30`); }
console.log(bad ? `МАТ В 2: ${bad} ошибок` : `МАТ В 2: ${MATE2.length} задач проверены, у каждой единственный ключ`);
process.exit(bad ? 1 : 0);
