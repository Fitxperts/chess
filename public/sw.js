/* Офлайн-режим «Вслепую». При установке сервис-воркер сразу скачивает всё, что нужно для работы без сети:
   страницу, шрифты, все разделы задач и Stockfish (свой сервер, /stockfish/, GPL-3). Поэтому приложение
   работает в режиме полёта сразу после первого открытия, а не только в тех разделах, где человек уже был.
   Страница: сначала сеть (обновления доходят сразу), но не дольше PAGE_WAIT_MS — на слабой связи из кэша.
   Задачи: из кэша, а свежую копию подтягиваем в фоне. Шрифты и движок: из кэша.
   Счётчики (/api/, /metrics, /health) не кэшируются.
   CACHE поднимать при каждом изменении файлов из PRECACHE (тест tests/test_server.py сверяет список). */
const CACHE = 'vslepuyu-bd8f774245c0';
const PAGE_WAIT_MS = 3500;
const SECTIONS = ['basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy'];
const FONTS = ['onest-cyrillic', 'onest-latin-ext', 'onest-latin', 'unbounded-cyrillic', 'unbounded-latin'];
const PRECACHE = [
  '/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/delete-data',
  ...FONTS.map(f => `/fonts/${f}-wght-normal.woff2`),
  ...SECTIONS.map(s => `/puzzles/${s}.json`),
  '/stockfish/stockfish.wasm.js', '/stockfish/stockfish.wasm', '/builtin.js',
];
// asm.js-версия движка (1,5 МБ) нужна только там, где нет WebAssembly
const ASM = '/stockfish/stockfish.js';

async function precache() {
  const c = await caches.open(CACHE);
  const list = typeof WebAssembly === 'object' ? PRECACHE : [...PRECACHE, ASM];
  // по одному файлу: сбой одного (обрыв на мобильной связи) не отменяет остальные; страница — обязательно
  const res = await Promise.allSettled(list.map(async u => {
    const r = await fetch(new Request(u, { cache: 'reload' }));
    if (!r.ok) throw new Error(u + ' ' + r.status);
    await c.put(u, r);
  }));
  if (res[0].status === 'rejected') throw res[0].reason;
}

self.addEventListener('install', e => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// страница спрашивает, всё ли скачано для работы без сети
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'offline-status' || !e.ports || !e.ports[0]) return;
  e.waitUntil(caches.open(CACHE).then(async c => {
    const have = new Set((await c.keys()).map(r => new URL(r.url).pathname));
    const need = PRECACHE.filter(u => !have.has(u));
    e.ports[0].postMessage({ ok: need.length === 0, missing: need });
    if (need.length) {   // докачиваем то, что не скачалось при установке
      await Promise.allSettled(need.map(async u => { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); }));
    }
  }));
});

function fromCache(key) { return caches.match(key, { ignoreSearch: true }); }

function networkFirst(e, key) {
  const net = fetch(e.request).then(r => {
    if (r.ok && (r.headers.get('content-type') || '').startsWith('text/html')) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); return r; }
    return fromCache(key).then(hit => hit || r);
  });
  // слабая связь: не ждём сеть дольше PAGE_WAIT_MS, отдаём сохранённую копию (сеть всё равно обновит кэш)
  const slow = new Promise(res => setTimeout(res, PAGE_WAIT_MS)).then(() => fromCache(key)).then(hit => hit || net);
  return Promise.race([net.catch(() => fromCache(key).then(hit => hit || Response.error())), slow]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (/^\/(api|metrics|health)/.test(p)) return;
  // под ключом '/' — только сама страница приложения; другие файлы, открытые как страница, идут мимо кэша
  if (p === '/' || p === '/index.html') {
    e.respondWith(networkFirst(e, '/'));
    return;
  }
  if (p === '/delete-data') { e.respondWith(networkFirst(e, '/delete-data')); return; }
  if (p.startsWith('/puzzles/')) {
    // задачи: сразу из кэша, свежий набор — в фоне
    e.respondWith(fromCache(p).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(p, copy))); } return r; });
      if (hit) { e.waitUntil(net.catch(() => null)); return hit; }
      return net;
    }));
    return;
  }
  // шрифты, движок, иконки, манифест: из кэша, иначе из сети с записью в кэш
  e.respondWith(fromCache(p).then(hit => hit || fetch(req).then(r => {
    if (r.ok && (/^\/(fonts|stockfish)\//.test(p) || p === '/builtin.js')) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(p, copy))); }
    return r;
  })));
});
