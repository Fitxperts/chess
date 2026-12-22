/* Офлайн-режим «Вслепую». public/sw.js собирает build.py из src/sw.js.
   CACHE — страница и её мелочи, своя копия на каждую версию. HEAVY — шрифты, задачи, движок: ключ «путь?h=хеш»,
   поэтому обновление страницы их заново не качает. Всё отдаётся из кэша сразу, новая версия ставится в фоне.
   Счётчики (/api/, /metrics, /health) не кэшируются. */
const VERSION = '2fb10df96970';
const PAGE = '8864d4cea9cd';
const CACHE = 'vslepuyu-' + VERSION;
const HEAVY = 'vslepuyu-heavy';
const CORE = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-maskable.png", "/delete-data", "/builtin.js"];
const HASH = {"/fonts/onest-cyrillic-wght-normal.woff2": "ab082c4c641f", "/fonts/onest-latin-wght-normal.woff2": "1084debad2f9", "/fonts/onest-latin-ext-wght-normal.woff2": "c299b8d2a1d7", "/fonts/unbounded-cyrillic-wght-normal.woff2": "8b2ece45d068", "/fonts/unbounded-latin-wght-normal.woff2": "6e5f8ae6895e", "/puzzles/basics.json": "13514bab5400", "/puzzles/tactics.json": "1ac3b3d2765b", "/puzzles/mate.json": "c58fd48b4fce", "/puzzles/endgame.json": "2ac3aa1bd23c", "/puzzles/openings.json": "edaa37e6334e", "/puzzles/strategy.json": "35f99ff50c5b", "/stockfish/stockfish.js": "7760a0b37f50", "/stockfish/stockfish.wasm.js": "56737757e4bd", "/stockfish/stockfish.wasm": "1b928d8c9e7e"};
const WASM = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
const NEED = Object.keys(HASH).filter(u => WASM ? u !== '/stockfish/stockfish.js' : !/wasm/.test(u));
const hkey = u => u + '?h=' + HASH[u];
const fresh = u => new Request(u, { cache: 'reload' });

async function fill() {
  const c = await caches.open(CACHE), h = await caches.open(HEAVY);
  const get = async (cache, key, u) => {
    if (await cache.match(key)) return;
    try { const r = await fetch(fresh(u)); if (r.ok) await cache.put(key, r); } catch (e) { /* нет сети — докачаем в следующий раз */ }
  };
  await Promise.all(CORE.map(u => get(c, u, u)).concat(NEED.map(u => get(h, hkey(u), u))));
}
async function status() {
  const c = await caches.open(CACHE), h = await caches.open(HEAVY);
  const have = await Promise.all(CORE.map(u => c.match(u)).concat(NEED.map(u => h.match(hkey(u)))));
  return { version: VERSION, page: PAGE, total: have.length, cached: have.filter(Boolean).length };
}
async function clean() {
  const names = await caches.keys();
  await Promise.all(names.filter(k => k.startsWith('vslepuyu-') && k !== CACHE && k !== HEAVY).map(k => caches.delete(k)));
  // прежние шрифты, задачи и движок держим, пока новые не скачаны все: обновление при плохой сети не должно оставить без движка
  const s = await status(); if (s.cached < s.total) return;
  const h = await caches.open(HEAVY), keep = new Set(Object.keys(HASH).map(hkey));
  await Promise.all((await h.keys()).map(r => { const u = new URL(r.url); return keep.has(u.pathname + u.search) ? null : h.delete(r); }));
}

self.addEventListener('install', e => {
  // страница обязательна; сбой тяжёлого файла установку не срывает
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(fresh))).then(fill).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(clean().then(() => self.clients.claim())); });
self.addEventListener('message', e => {
  const port = e.ports && e.ports[0];
  if (!port || !e.data) return;
  if (e.data.type === 'status') e.waitUntil(status().then(s => port.postMessage(s)));
  if (e.data.type === 'fill') e.waitUntil(fill().then(clean).then(status).then(s => port.postMessage(s)));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  const heavy = Object.prototype.hasOwnProperty.call(HASH, path);
  if (!heavy && CORE.indexOf(path) < 0) return;
  const name = heavy ? HEAVY : CACHE, key = heavy ? hkey(path) : path;
  e.respondWith(caches.open(name).then(c => c.match(key).then(hit => {
    if (hit) return hit;
    return fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(c.put(key, copy)); }
      return r;
    }).catch(async err => { const old = heavy && await c.match(path, { ignoreSearch: true }); if (old) return old; throw err; });   // нет сети — прежняя версия файла
  })));
});
