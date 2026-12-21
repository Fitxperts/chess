// Установка и работа без сети как у покупателя: телефон, один заход с интернетом, дальше — режим полёта.
// Запуск: node tests/browser/offline.cjs (localhost — сервис-воркер работает только на https или localhost)
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 20000 + Math.floor(Math.random() * 2000);
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };
(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(base + '/health'); if (r.ok) break; } catch (e) { /* стартует */ } await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'ru-RU' });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(base + '/');
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => {});
    const cdp = await ctx.newCDPSession(page);
    const inst = await cdp.send('Page.getInstallabilityErrors');
    ok(inst.installabilityErrors.length === 0, 'установка: Chrome считает сайт устанавливаемым приложением ' + JSON.stringify(inst.installabilityErrors));
    const man = await cdp.send('Page.getAppManifest');
    ok(!man.errors.length && /"id"/.test(man.data) && /screenshots/.test(man.data), 'манифест без ошибок, есть id и скриншоты для окна установки');
    ok(await page.locator('#installBar #instGo').count() === 1, 'главная: кнопка «Установить»');
    // системное окно установки (beforeinstallprompt) Chrome без окна не показывает — проверяем запасной путь
    await page.evaluate(() => { PWA.prompt = null; });
    await page.click('#instGo'); await page.waitForTimeout(200);
    ok(await page.locator('#instHelp').count() === 1, 'без системного окна установки — понятная подсказка, как поставить');
    await page.click('#instClose');
    // всё для офлайна скачано заранее, без захода в разделы
    const st = await page.evaluate(async () => { for (let i = 0; i < 100; i++) { const r = await pwaOfflineCheck(); if (r && r.ok) return r; await new Promise(r => setTimeout(r, 200)); } return pwaOfflineCheck(); });
    ok(st && st.ok, 'офлайн: движок, задачи и шрифты скачаны при первом заходе ' + JSON.stringify(st && st.missing));
    await ctx.setOffline(true);
    await page.goto(base + '/?pwa=1'); await page.waitForSelector('.path', { timeout: 10000 });
    ok(await page.locator('.step[data-run]').count() === 9, 'режим полёта: главная открылась');
    const res = await page.evaluate(async () => {
      const vs = window.__vs, out = {};
      vs.Engine.init(); for (let i = 0; i < 80 && !vs.Engine.ready && !vs.Engine.failed; i++) await new Promise(r => setTimeout(r, 100));
      out.sf = vs.Engine.ready && !vs.Engine.failed ? await vs.Engine.best('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 20, 300) : null;
      out.sec = {}; for (const s of ['basics', 'tactics', 'mate', 'endgame', 'openings', 'strategy']) { try { out.sec[s] = Object.keys(await vs.loadSection(s)).length; } catch (e) { out.sec[s] = 0; } }
      out.builtin = await Builtin.move('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 3, 0);
      return out;
    });
    ok(typeof res.sf === 'string' && /^[a-h][1-8]/.test(res.sf), 'режим полёта: Stockfish отвечает ' + res.sf);
    ok(Object.values(res.sec).every(n => n > 0), 'режим полёта: все 6 разделов задач открываются ' + JSON.stringify(res.sec));
    ok(res.builtin && res.builtin.from, 'встроенный движок считает в отдельном потоке');
    // партия без сети на сильном уровне
    await page.evaluate(() => { const s = window.__vs.state(); s.settings.level = 6; s.settings.color = 'w'; s.settings.mode = 'list'; s.cur = null; });
    await page.evaluate(() => startGame());
    await page.fill('#inp', 'e4'); await page.click('#send');
    await page.waitForFunction(() => document.querySelectorAll('#ml .m').length >= 2, null, { timeout: 15000 }).catch(() => {});
    ok(await page.locator('#ml .m').count() >= 2, 'режим полёта: партия на 6-м уровне, соперник ответил');
    ok(await page.locator('#hf').count() === 1, 'в партии есть режим «без рук»');
    await page.evaluate(() => settingsScreen());
    ok(/Работает без интернета/.test(await page.textContent('#offst')), 'настройки: «работает без интернета»');
    ok(!errs.length, 'без ошибок на странице ' + errs.slice(0, 3).join(' | '));
  } catch (e) { failed++; console.log('  FAIL ' + e.message.split('\n')[0]); }
  await browser.close(); srv.kill();
  console.log(failed ? `ОФЛАЙН: ${failed} провал(ов)` : 'ОФЛАЙН: всё ок');
  process.exit(failed ? 1 : 0);
})();
