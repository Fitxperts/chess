// Голос не ходит за соперника; обновление при плохой сети не стирает офлайн-набор; вкладка не затирает прогресс приложения.
// Запуск: node tests/browser/guards.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..', '..'); const PORT = 25500 + Math.floor(Math.random() * 2000);
let failed = 0; const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 80; i++) { try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }); await r.text(); if (r.ok) break; } catch (e) { /* ещё стартует */ } await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    await ctx.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.__rec = this; this.onstart && this.onstart(); } stop() {} abort() {} }; });
    const page = await ctx.newPage(); await page.goto(base + '/');
    await page.click('.step[data-run="game"]'); await page.click('#md button[data-k="full"]'); await page.click('#lv button[data-l="1"]'); await page.click('#cl button[data-c="w"]'); await page.click('#start'); await page.waitForSelector('#gb');
    await page.evaluate(() => { window.__vs.Builtin.move = () => new Promise(r => { window.__answer = () => r({ from: 'g8', to: 'f6' }); }); });
    await page.click('#mic'); await page.click('#gb [data-sq="e2"]'); await page.click('#gb [data-sq="e4"]'); await page.waitForTimeout(100);
    await page.evaluate(() => window.__rec.onresult({ results: [[{ transcript: 'е5' }]] })); await page.waitForTimeout(600);
    const list = () => page.evaluate(() => document.querySelector('#ml').innerText.replace(/\s+/g, ' ').trim());
    ok(await list() === '1.e4', 'голос во время хода соперника ничего не делает — ' + await list());
    await page.evaluate(() => window.__answer()); await page.waitForTimeout(700);
    ok(/^1\.e4 Кf6$/.test(await list()), 'соперник ходит своей фигурой — ' + await list());

    // прогресс из второго окна не теряется
    const p2 = await ctx.newPage(); await p2.goto(base + '/');
    await p2.evaluate(() => { const s = window.__vs.state(); s.pz.zzz1 = 1; localStorage.setItem('vslepuyu_v1', JSON.stringify(s)); }); await page.waitForTimeout(200);
    ok(await page.evaluate(() => window.__vs.state().pz.zzz1 === 1), 'решённое в приложении видно открытой вкладке и не затирается');

    // обновление при плохой сети: старый набор остаётся
    for (let i = 0; i < 60; i++) { const s = await p2.evaluate(() => window.__vs.pwaAsk('status')); if (s && s.cached >= s.total) break; await p2.waitForTimeout(400); }
    await p2.evaluate(async () => { const h = await caches.open('vslepuyu-heavy'); const k = (await h.keys()).find(r => r.url.includes('/puzzles/mate.json')); await h.put('/puzzles/mate.json?h=old', await h.match(k)); await h.delete(k); });
    const has = () => p2.evaluate(async () => { const h = await caches.open('vslepuyu-heavy'); return [!!(await h.match('/puzzles/mate.json?h=old')), await fetch('/puzzles/mate.json').then(r => r.ok).catch(() => false), await window.__vs.pwaAsk('status').then(s => s.cached >= s.total)]; });
    await ctx.setOffline(true); await p2.evaluate(() => window.__vs.pwaAsk('fill')); const off = await has();
    ok(off[0] && off[1] && !off[2], 'неполное обновление без сети: прежний файл на месте и открывается — ' + off);
    await ctx.setOffline(false); await p2.evaluate(() => window.__vs.pwaAsk('fill')); const on = await has();
    ok(!on[0] && on[1] && on[2], 'набор докачан целиком — старое убрано — ' + on);
  } catch (e) { failed++; console.log('  FAIL исключение: ' + (e && e.stack || e)); } finally { await browser.close(); srv.kill(); fs.rmSync(data, { recursive: true, force: true }); }
  if (failed) { console.log(`ЗАЩИТА: провалов ${failed}`); process.exit(1); }
  console.log('ЗАЩИТА: всё зелёное');
})();
