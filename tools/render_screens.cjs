// Скриншоты для окна установки приложения (manifest.screenshots): телефон 390×844 ×2 и компьютер 1280×800.
// Запуск: node tools/render_screens.cjs (нужен playwright). Снимает настоящий serve.py.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..');
const PORT = 22000 + Math.floor(Math.random() * 1000);
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(base + '/health'); if (r.ok) break; } catch (e) { /* стартует */ } await new Promise(r => setTimeout(r, 100)); }
  const b = await chromium.launch();
  const out = n => path.join(ROOT, 'public', 'screens', n);
  const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', serviceWorkers: 'block' });
  const p = await phone.newPage();
  await p.goto(base + '/'); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.getElementById('installBar'); if (e) e.remove(); });
  await p.screenshot({ path: out('home.png') });
  await p.evaluate(() => { const s = window.__vs.state(); s.settings.mode = 'empty'; s.settings.level = 3; s.cur = null; startGame(); });
  await p.fill('#inp', 'e4'); await p.click('#send'); await p.waitForTimeout(1500);
  await p.fill('#inp', 'Nf3'); await p.click('#send'); await p.waitForTimeout(1500);
  await p.screenshot({ path: out('game.png') });
  await p.evaluate(() => catalogScreen('tactics')); await p.waitForSelector('.tcard'); await p.waitForTimeout(300);
  await p.screenshot({ path: out('topics.png') });
  const wide = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU', serviceWorkers: 'block' });
  const w = await wide.newPage(); await w.goto(base + '/'); await w.waitForTimeout(600);
  await w.evaluate(() => { const e = document.getElementById('installBar'); if (e) e.remove(); });
  await w.screenshot({ path: out('wide.png') });
  await b.close(); srv.kill();
})();
