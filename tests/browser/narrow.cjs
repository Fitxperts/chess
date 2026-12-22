// Узкие телефоны (320, 360, 390) на Chromium, а если установлены — и на движках Safari и Firefox: ничего не наезжает и не вылезает.
// Запуск: node tests/browser/narrow.cjs
const pw = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..', '..'); const PORT = 29500 + Math.floor(Math.random() * 2000);
let failed = 0; const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
// соседи в строке не пересекаются, текст кнопок помещается
const look = sel => { const bad = []; const box = e => { const r = document.createRange(); r.selectNodeContents(e); const a = e.getBoundingClientRect(), t = r.getBoundingClientRect(); return { l: Math.min(a.left, t.width ? t.left : a.left), r: Math.max(a.right, t.width ? t.right : a.right), t: a.top, b: a.bottom }; };
  for (const row of document.querySelectorAll(sel)) { const k = [...row.children].filter(e => e.offsetWidth && !e.classList.contains('spacer')).map(e => [e, box(e.querySelector('.wm') || e)]);
    for (let i = 0; i < k.length; i++) { if (k[i][1].r > innerWidth + 1) bad.push('за краем: ' + k[i][0].textContent.trim().slice(0, 30));
      for (let j = i + 1; j < k.length; j++) { const a = k[i][1], b = k[j][1]; if (a.r > b.l + 1 && b.r > a.l + 1 && a.b > b.t + 1 && b.b > a.t + 1) bad.push('наезд: ' + k[i][0].textContent.trim().slice(0, 24) + ' / ' + k[j][0].textContent.trim().slice(0, 24)); } } }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('страница шире экрана'); return bad; };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 80; i++) { try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }); await r.text(); if (r.ok) break; } catch (e) { /* ещё стартует */ } await new Promise(r => setTimeout(r, 100)); }
  try {
    for (const eng of ['chromium', 'webkit', 'firefox']) {
      if (eng !== 'chromium' && !fs.existsSync(pw[eng].executablePath())) { console.log(`  --   ${eng} не установлен, пропуск`); continue; }
      const browser = await pw[eng].launch();
      for (const w of [320, 360, 390]) for (const locale of ['ru-RU', 'uz-UZ']) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale, userAgent: pw.devices['iPhone 13'].userAgent }); const page = await ctx.newPage(); const bad = [];
        await page.goto(base + '/'); await page.waitForSelector('.hdr'); await page.evaluate(() => document.fonts.ready);
        if (!(await page.locator('#instbar').count())) bad.push('нет плашки установки');
        bad.push(...await page.evaluate(look, '.hdr, .instbar'));
        if (await page.evaluate(() => getComputedStyle(document.querySelector('#lang')).appearance !== 'none')) bad.push('родной вид списка языков');
        await page.click('.step[data-run="game"]'); bad.push(...await page.evaluate(look, '.seg, .top'));
        await page.click('#start'); await page.waitForSelector('#gb'); bad.push(...await page.evaluate(look, '.top'));
        await page.evaluate(() => window.__vs.analysisScreen()); await page.waitForSelector('#ab'); bad.push(...await page.evaluate(look, '.top'));
        ok(!bad.length, `${eng} ${w}px ${locale}: ничего не наезжает ${bad.join(' | ')}`); await ctx.close();
      }
      await browser.close();
    }
  } catch (e) { failed++; console.log('  FAIL исключение: ' + (e && e.stack || e)); } finally { srv.kill(); fs.rmSync(data, { recursive: true, force: true }); }
  if (failed) { console.log(`УЗКИЕ ЭКРАНЫ: провалов ${failed}`); process.exit(1); }
  console.log('УЗКИЕ ЭКРАНЫ: всё зелёное');
})();
