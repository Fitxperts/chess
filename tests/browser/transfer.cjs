// Перенос прогресса ссылкой: телефон → компьютер, без файла и без сервера.
// Запуск: node tests/browser/transfer.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..', '..'); const PORT = 28500 + Math.floor(Math.random() * 2000);
let failed = 0; const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 80; i++) { try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }); await r.text(); if (r.ok) break; } catch (e) { /* ещё стартует */ } await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch();
  try {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await phone.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(base + '/');
    await p.evaluate(() => { const s = window.__vs.state(); for (let i = 0; i < 3000; i++) s.pz['t' + i] = 1; });
    await p.click('#set'); await p.click('#s_link'); await p.waitForSelector('.toast');
    const link = await p.evaluate(() => navigator.clipboard.readText());
    ok(link.startsWith(base + '/#progress=1.'), `телефон: ссылка скопирована (${link.length} знаков при 3000 решённых задач)`);

    const pc = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' }); const q = await pc.newPage(); q.on('pageerror', e => errs.push(String(e)));
    const sent = []; q.on('request', r => { if (/progress/.test(r.url().split('#')[0]) || /progress/.test(r.postData() || '')) sent.push(r.url()); });
    const n = () => q.evaluate(() => Object.keys(window.__vs.state().pz).length);
    await q.goto(link); await q.waitForSelector('[data-y]');
    ok(await n() === 0 && !/progress/.test(q.url()), 'компьютер: без ответа на вопрос ничего не меняется, ссылка убрана из адреса');
    await q.click('[data-n]'); ok(await n() === 0, '«Отмена» оставляет свой прогресс');
    await q.click('#set'); await q.click('#s_paste'); await q.fill('#tpaste', 'вот ссылка: ' + link); await q.click('[data-y]');
    await q.waitForFunction(() => /ссылки/.test((document.querySelector('.dlgt') || {}).textContent || '')); await q.click('[data-y]');
    ok(await n() === 3000, 'вставка ссылки внутри приложения переносит прогресс');
    await q.reload(); await q.waitForSelector('#set'); ok(await n() === 3000, 'после перезагрузки прогресс на месте');
    ok(sent.length === 0, 'прогресс не уходит на сервер');

    const bad = await q.evaluate(async () => {
      const zip = async s => { const b = await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); return '#progress=1.' + btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
      const f = window.__vs.progressFromLink;
      return [await f('#progress=1.AAAA'), await f('мусор'), await f(await zip('{"app":"other","state":{}}')), await f(await zip('{"app":"vslepuyu","state":{"x":"' + 'a'.repeat(3e6) + '"}}'))];
    });
    ok(bad.every(x => x === null), 'обрезанная, чужая и раздутая ссылка не принимаются');
    ok(errs.length === 0, 'ошибок страницы нет ' + errs.slice(0, 2).join('; '));
  } catch (e) { failed++; console.log('  FAIL исключение: ' + (e && e.stack || e)); } finally {
    await browser.close(); srv.kill(); try { fs.rmSync(data, { recursive: true, force: true }); } catch (e) { /* временная папка */ }
  }
  if (failed) { console.log(`ПЕРЕНОС: провалов ${failed}`); process.exit(1); }
  console.log('ПЕРЕНОС: всё зелёное');
})();
