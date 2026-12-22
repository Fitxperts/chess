// Доска анализа, меню доски, перетаскивание, темы — глазами покупателя: телефон и компьютер, без сети.
// Запуск: node tests/browser/analysis.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 23000 + Math.floor(Math.random() * 2000);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { failed++; console.log('  FAIL ' + m); } };
const PGN = '[Event "t"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://localhost:${PORT}`;
  for (let i = 0; i < 80; i++) { try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(1000) }); await r.text(); if (r.ok) break; } catch (e) { /* ещё стартует */ } await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch();
  try {
    for (const [name, viewport] of [['телефон', { width: 390, height: 844 }], ['компьютер', { width: 1280, height: 860 }]]) {
      const ctx = await browser.newContext({ viewport, locale: 'ru-RU' });
      const page = await ctx.newPage(); const errs = [];
      page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
      await page.goto(base + '/'); await page.waitForSelector('#set');
      const box = await page.locator('#set').boundingBox();
      ok(box.x + box.width <= viewport.width, `${name}: кнопка настроек целиком на экране (край ${Math.round(box.x + box.width)} из ${viewport.width})`);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: главная не шире экрана`);
      for (let i = 0; i < 60; i++) { const s = await page.evaluate(() => window.__vs.pwaAsk('status')); if (s && s.cached >= s.total) break; await page.waitForTimeout(500); }
      await ctx.setOffline(true); await page.reload(); await page.waitForSelector('#anl');

      await page.click('#anl'); await page.waitForSelector('#ab');
      await page.waitForSelector('.aline', { timeout: 20000 }).catch(() => {});
      ok(await page.locator('.aline').count() === 3, `${name}: без сети Stockfish показывает 3 линии`);
      ok(await page.locator('#ab .arrows .ar').count() === 1, `${name}: лучший ход показан стрелкой`);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: анализ не шире экрана`);
      // перетаскивание
      const c = async s => { const b = await page.locator(`#ab [data-sq="${s}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
      const [x1, y1] = await c('e2'), [x2, y2] = await c('e4');
      await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 }); await page.mouse.move(x2, y2, { steps: 4 }); await page.mouse.up();
      ok(/e4/.test(await page.textContent('#aml')), `${name}: фигуру можно перетащить (e2–e4)`);
      ok(await page.locator('.dragghost').count() === 0, `${name}: после перетаскивания ничего не висит`);
      await page.keyboard.press('ArrowLeft'); ok(await page.evaluate(() => window.__vs.an.pos()) === 0, `${name}: стрелка ← — ход назад`);
      await page.keyboard.press('ArrowRight'); ok(await page.evaluate(() => window.__vs.an.pos()) === 1, `${name}: стрелка → — ход вперёд`);

      // PGN и разбор партии: 3…Кf6?? зевает мат
      await page.click('#apgn'); await page.fill('#apt', 'это не партия'); await page.click('.overlay [data-y]');
      ok(/Не получилось/.test(await page.textContent('#ape')), `${name}: на чужой текст — понятное объяснение`);
      await page.fill('#apt', PGN); await page.click('.overlay [data-y]'); await page.waitForTimeout(200);
      ok(await page.locator('#aml .m').count() === 7, `${name}: партия из PGN загружена, 7 полуходов`);
      // во время разбора загрузили другую партию — разбор отменяется, экран живой
      await page.click('#arev'); await page.waitForTimeout(150); await page.click('#apgn'); await page.fill('#apt', PGN); await page.click('.overlay [data-y]'); await page.waitForTimeout(200);
      ok(!(await page.evaluate(() => window.__vs.an.reviewing())) && !(await page.locator('#arev').isDisabled()), `${name}: загрузка партии во время разбора его отменяет`);
      // движок замолчал и упал — поднимается сам
      await page.evaluate(() => window.__vs.Analyzer.crash()); await page.click('#a2'); await page.waitForSelector('.aline', { timeout: 20000 }).catch(() => {});
      ok(await page.locator('.aline').count() === 3, `${name}: после сбоя движок поднялся сам`); await page.click('#a0');
      await page.click('#arev'); await page.waitForFunction(() => !window.__vs.an.reviewing(), null, { timeout: 40000 }).catch(() => {});
      const marks = await page.evaluate(() => window.__vs.an.marks());
      ok(marks[5] === '??' && marks[0] === '' && marks[1] === '' && marks[6] === '', `${name}: разбор нашёл зевок 3…Кf6?? и не ругает хорошие ходы — ${JSON.stringify(marks)} ${await page.evaluate(() => window.__vs.an.evals().join(" "))}`);
      await page.click('#a3'); await page.waitForTimeout(150);
      ok(/Мат/.test(await page.textContent('#alines')) && /1-0/.test(await page.textContent('#evt')), `${name}: на мате шкала и подпись верные`);

      // расстановка: ошибка → понятная причина → верная позиция
      await page.click('#aset'); await page.click('#sclr'); await page.click('#sok');
      ok(/ровно один/.test(await page.textContent('#serr')), `${name}: пустая доска не принимается, причина названа`);
      const put = async (p, s) => { await page.click(`.pb[data-b="${p}"]`); await page.click(`#sbv [data-sq="${s}"]`); };
      await put('wk', 'g6'); await put('bk', 'h8'); await put('wr', 'a1'); await page.click('#sok');
      await page.waitForFunction(() => /М1/.test((document.querySelector('#evt') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
      ok(/М1/.test(await page.textContent('#evt')), `${name}: в расставленной позиции движок видит мат в 1`);

      // второй палец не оставляет «призрак» фигуры
      const ghosts = await page.evaluate(() => { const pc = document.querySelectorAll('#ab .pc'); const ev = (el, t, id, x, p) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, isPrimary: p, clientX: x, clientY: x }));
        ev(pc[0], 'pointerdown', 11, 50, true); ev(document, 'pointermove', 11, 90, true); ev(pc[1], 'pointerdown', 12, 60, false); ev(document, 'pointerup', 12, 60, false); ev(document, 'pointercancel', 11, 90, true); return document.querySelectorAll('.dragghost').length; });
      ok(ghosts === 0, `${name}: второй палец не ломает перетаскивание`);
      // меню доски: цвет, возможные ходы
      await page.click('#agear'); await page.click('.bth.wood');
      ok(await page.evaluate(() => document.documentElement.dataset.board) === 'wood', `${name}: цвет доски меняется из меню`);
      await page.uncheck('#bmenu input[data-k="dots"]'); await page.keyboard.press('Escape');
      ok(await page.locator('#bmenu').count() === 0, `${name}: меню закрывается`);
      // объяснение хода: вилка, вскрытый шах, взятие, мат, тихий ход
      const ex=await page.evaluate(()=>[['r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1','Nc7+'],['4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1','Nc3+'],['4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1','exd5'],['6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1','Ra8#'],['4k3/8/8/8/8/8/P7/4K3 w - - 0 1','a3']].map(([f,m])=>{ const g=new Chess(f); const r=g.move(m); return window.__vs.explainMove(g,r); }));
      ok(/Двойной удар.*(король.*ладья|ладья.*король)/i.test(ex[0])&&/Вскрытый/.test(ex[1])&&/Взято: пешка/i.test(ex[2])&&/^Мат/.test(ex[3])&&/Тихий/.test(ex[4]), `${name}: объяснения ходов верные ${JSON.stringify(ex)}`);
      // светлая тема сохраняется
      await page.goto(base + '/'); await page.click('#set'); await page.click('#s_theme button[data-v="light"]'); await page.reload(); await page.waitForSelector('#set');
      ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', `${name}: светлая тема сохраняется после перезапуска`);
      ok(errs.length === 0, `${name}: ошибок в консоли нет ${errs.slice(0, 3).join(' | ')}`);
      await ctx.close();
    }
  } catch (e) { failed++; console.log('  FAIL исключение: ' + (e && e.stack || e)); } finally { await browser.close(); srv.kill(); fs.rmSync(data, { recursive: true, force: true }); }
  if (failed) { console.log(`АНАЛИЗ: провалов ${failed}`); process.exit(1); }
  console.log('АНАЛИЗ: всё зелёное');
})();
