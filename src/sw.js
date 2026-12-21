/* Офлайн-режим «Вслепую». Файл public/sw.js собирает build.py из src/sw.js: подставляет версию
   (хеш страницы и всех файлов списка) — меняется любой файл, меняется имя кэша, и приложение обновляется целиком.
   При установке скачивается всё, что нужно без сети: страница, значки, шрифты, задачи по темам и движок Stockfish.
   Дальше всё отдаётся из кэша сразу (без ожидания сети), новая версия докачивается в фоне.
   Счётчики (/api/, /metrics, /health) не кэшируются. */
const VERSION = '__VERSION__';
const CACHE = 'vslepuyu-' + VERSION;
const CORE = __CORE__;
const EXTRA = __EXTRA__;
const WASM = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
const ENGINE = WASM ? ['/stockfish/stockfish.wasm.js', '/stockfish/stockfish.wasm'] : ['/stockfish/stockfish.js'];
const ALL = CORE.concat(EXTRA, ENGINE);
const fresh = u => new Request(u, { cache: 'no-cache' });   // сервер подтверждает, что файл не менялся

async function fill(list) {
  const c = await caches.open(CACHE);
  let got = 0;
  await Promise.all(list.map(async u => {
    if (await c.match(u)) { got++; return; }
    try { const r = await fetch(fresh(u)); if (r.ok) { await c.put(u, r); got++; } } catch (e) { /* нет сети — файл останется в прежнем кэше, страница докачает при запуске */ }
  }));
  return got;
}
/* прежний кэш стираем, только когда новый набор скачан целиком: иначе обновление при плохой сети оставило бы без движка */
async function tidy() {
  const s = await status();
  if (s.cached < s.total) return s;
  await Promise.all((await caches.keys()).filter(k => k.startsWith('vslepuyu-') && k !== CACHE).map(k => caches.delete(k)));
  return s;
}
async function status() {
  const c = await caches.open(CACHE);
  const have = await Promise.all(ALL.map(u => c.match(u)));
  return { version: VERSION, total: ALL.length, cached: have.filter(Boolean).length };
}

self.addEventListener('install', e => {
  // страница, значки и шрифты обязательны; задачи и движок докачиваются тут же, сбой одного файла установку не срывает
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(fresh))).then(() => fill(EXTRA.concat(ENGINE))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(tidy().then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  const port = e.ports && e.ports[0];
  if (!port || !e.data) return;
  if (e.data.type === 'status') e.waitUntil(status().then(s => port.postMessage(s)));
  if (e.data.type === 'fill') e.waitUntil(fill(ALL).then(tidy).then(s => port.postMessage(s)));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/^\/(api|metrics|health)/.test(url.pathname)) return;
  const key = (url.pathname === '/' || url.pathname === '/index.html') ? '/' : url.pathname;
  if (req.mode === 'navigate' && key !== '/' && key !== '/delete-data') return;
  if (ALL.indexOf(key) < 0 && !/^\/(stockfish|fonts|puzzles)\//.test(key)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(key).then(hit => {
    if (hit) return hit;
    return fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(c.put(key, copy)); }
      return r;
    }).catch(async err => { const old = await caches.match(key); if (old) return old; throw err; });
  })));
});
