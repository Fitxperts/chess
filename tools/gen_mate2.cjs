// Генератор задач «мат в 2 хода» для слепых задач: node tools/gen_mate2.cjs [секунд] [seed] [процессов]
// Строит случайные позиции, перебором (lib/chess.js) оставляет те, где у белых нет мата в 1
// и ровно ОДИН первый ход, после которого на любой ответ чёрных есть мат. Пишет src/mate2.js.
// Проверка набора — tests/browser/mate2.cjs (входит в verify.sh). Перегенерация меняет номера задач:
// список решённых у пользователей (m2seen) просто начнёт указывать на другие задачи — не страшно, но не делать без нужды.
'use strict';
const fs = require('fs');
const path = require('path');
const { Chess } = require('../lib/chess.js');
const { mate2Keys } = require('../src/mate2solve.js');

const { fork } = require('child_process');
const SECONDS = +(process.argv[2] || 600);
let seed = +(process.argv[3] || 20261211);
const PROCS = +(process.argv[4] || 4);
const IS_CHILD = process.env.MATE2_CHILD === '1';
// mulberry32: целочисленный генератор (простой LCG в числах JS теряет точность и зацикливается)
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const FILES = 'abcdefgh';
const ALL = []; for (const r of '12345678') for (const f of FILES) ALL.push(f + r);
const kdist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]));

// Наборы белых фигур: от простых (ферзь, две ладьи) до этюдных (слон с конём)
const WHITE = [['q'], ['r', 'r'], ['q', 'r'], ['q', 'n'], ['q', 'b'], ['r', 'b'], ['r', 'n'], ['r', 'b', 'n'], ['q', 'p', 'p'],
  ['r', 'r', 'b'], ['q', 'n', 'n'], ['b', 'b', 'n'], ['r', 'n', 'n'], ['q', 'r', 'b'], ['r', 'b', 'b'], ['q', 'b', 'n', 'p']];
const BLACK = [[], ['p'], ['p', 'p'], ['p', 'p', 'p'], ['n'], ['b', 'p'], ['r', 'p'], ['p', 'p', 'n'], ['r', 'p', 'p'], ['q', 'p', 'p'], ['b', 'n', 'p', 'p'], ['r', 'b', 'p', 'p', 'p']];

function position() {
  const g = new Chess(); g.clear(); const used = new Set();
  const put = (type, color, s) => {
    if (used.has(s) || (type === 'p' && (s[1] === '1' || s[1] === '8'))) return false;
    if (!g.put({ type, color }, s)) return false; used.add(s); return true;
  };
  const edge = ALL.filter(s => s[1] === '8' || s[1] === '7' && rnd() < 0.3 || s[0] === 'a' || s[0] === 'h');
  const bk = pick(edge); put('k', 'b', bk);
  let wk; do { wk = pick(ALL); } while (kdist(wk, bk) < 2 || (rnd() < 0.5 && kdist(wk, bk) > 3));
  put('k', 'w', wk);
  for (const ty of pick(WHITE)) for (let i = 0; i < 40 && !put(ty, 'w', pick(ALL)); i++);
  for (const ty of pick(BLACK)) {
    const near = ALL.filter(s => !used.has(s) && kdist(s, bk) <= (ty === 'p' ? 2 : 3));
    if (near.length) for (let i = 0; i < 20 && !put(ty, 'b', pick(near)); i++);
  }
  const board = g.fen().split(' ')[0];
  if (new Chess(board + ' b - - 0 1').in_check()) return null;
  return board + ' w - - 0 1';
}

// Сложность: фигур на доске, «тихий» ключ без шаха, жертва, число защит у чёрных
function difficulty(fen, key) {
  const g = new Chess(fen); const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  const m = g.move(key); const replies = g.moves().length;
  const quiet = !/[+#]/.test(m.san) && !m.captured;
  const sac = (() => { // ключевая фигура может быть взята
    return g.moves({ verbose: true }).some(r => r.to === m.to);
  })();
  return pieces + (quiet ? 4 : 0) + (sac ? 3 : 0) + Math.min(replies, 12) / 2;
}

function search() {
  const out = []; const seen = new Set(); const t0 = Date.now(); let tries = 0;
  while ((Date.now() - t0) / 1000 < SECONDS) {
    tries++;
    const fen = position(); if (!fen || seen.has(fen)) continue;
    const g = new Chess(fen); if (g.in_check() || g.game_over()) continue;
    const keys = mate2Keys(Chess, fen);
    if (keys && keys.length === 1) { seen.add(fen); out.push({ fen, key: keys[0], d: difficulty(fen, keys[0]) }); }
  }
  return { out, tries };
}

if (IS_CHILD) {
  process.send(search());
} else {
  const parts = Array.from({ length: PROCS }, (_, i) => new Promise((res, rej) => {
    const c = fork(__filename, [String(SECONDS), String(seed + i * 7919), '1'], { env: { ...process.env, MATE2_CHILD: '1' } });
    c.on('message', res); c.on('error', rej);
    c.on('exit', code => rej(new Error('процесс-исполнитель завершился с кодом ' + code)));
  }));
  Promise.all(parts).then(rs => {
    const byFen = new Map(); let tries = 0;
    for (const r of rs) { tries += r.tries; for (const p of r.out) byFen.set(p.fen, p); }
    const out = [...byFen.values()].sort((a, b) => a.d - b.d || (a.fen < b.fen ? -1 : 1));
    // 8 уровней поровну по сложности
    const per = Math.ceil(out.length / 8);
    const rows = out.map((p, i) => [p.fen.split(' ')[0], p.key, 1 + Math.floor(i / per)]);
    const body = '/* Задачи «мат в 2», сгенерированы tools/gen_mate2.cjs (' + rows.length + ' шт., у каждой ровно один ключевой ход).\n' +
      '   [расстановка FEN, ключевой ход SAN, уровень 1–8]. Белые начинают. Проверка — tests/browser/mate2.cjs. */\n' +
      'const MATE2=' + JSON.stringify(rows).replace(/\],\[/g, '],\n[') + ';\n';
    fs.writeFileSync(path.join(__dirname, '..', 'src', 'mate2.js'), body);
    console.log(`позиций ${tries}, задач ${rows.length}, по уровням ${per}`);
  }).catch(e => { console.error('генератор упал:', e); process.exit(1); });
}
