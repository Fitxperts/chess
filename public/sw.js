/* Офлайн-режим «Вслепую»: страница — сначала сеть (чтобы обновления доходили сразу), без сети — из кэша.
   Иконки и Stockfish (свой сервер, /stockfish/) — из кэша. Задачи по темам (/puzzles/) — сначала сеть, без сети из кэша. Счётчики (/api/, /metrics, /health) не кэшируются. */
const CACHE = 'vslepuyu-v7';
const CORE = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/delete-data'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (/^\/(api|metrics|health)/.test(url.pathname)) return;
    if (url.pathname === '/' || url.pathname === '/index.html') {
      // в кэш — только сама страница; на сбой сети или 5xx во время выкатки — сохранённая копия
      e.respondWith(fetch(req).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('/', copy)); return r; }
        return caches.match('/').then(hit => hit || r);
      }).catch(() => caches.match('/').then(hit => hit || Response.error())));
      return;
    }
    if (url.pathname === '/delete-data') {
      // страница удаления данных: сначала сеть, без сети — копия из кэша
      e.respondWith(fetch(req).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('/delete-data', copy)); return r; }
        return caches.match('/delete-data').then(hit => hit || r);
      }).catch(() => caches.match('/delete-data').then(hit => hit || Response.error())));
      return;
    }
    if (req.mode === 'navigate') return;
    if (url.pathname.startsWith('/puzzles/')) {
      // задачи по темам: сначала сеть (свежий набор), без сети — сохранённая копия раздела
      e.respondWith(fetch(req).then(r => {
        if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); return r; }
        return caches.match(req).then(hit => hit || r);
      }).catch(() => caches.match(req).then(hit => hit || Response.error())));
      return;
    }
    if (url.pathname.startsWith('/fonts/')) {
      e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); } return r; })));
      return;
    }
    if (url.pathname.startsWith('/stockfish/')) {
      // движок кэшируется при первой партии — дальше сильные уровни работают и без сети
      e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
        // запись в кэш держит сервис-воркер живым (waitUntil): закрыли вкладку — пара wasm.js + wasm всё равно доедет
        if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
        return r;
      })));
      return;
    }
    e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
  }
});
