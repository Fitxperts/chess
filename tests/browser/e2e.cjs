// Прогон всех режимов в браузере через настоящий serve.py (с CSP), телефон 390×844.
// Запуск: node tests/browser/e2e.cjs   (нужны playwright и stockfish.js@10.0.2 из package.json)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
const SF = process.env.STOCKFISH_JS || path.join(ROOT, 'node_modules/stockfish.js/stockfish.js');
const SHOTS = process.env.SHOTS || '';
const PORT = 18000 + Math.floor(Math.random() * 2000);
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };

async function waitUp(url) {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch (e) { /* ещё стартует */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('serve.py не поднялся');
}

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'inherit' });
  const base = `http://127.0.0.1:${PORT}`;
  const browser = await chromium.launch();
  try {
    await waitUp(base + '/health');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    if (fs.existsSync(SF)) await ctx.route('**/stockfish.js', r => r.fulfill({ path: SF, contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }));
    else console.log('  (stockfish.js нет локально — уровни 3+ проверяются на встроенном движке)');
    await ctx.route('**/stockfish.wasm', r => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/stockfish\.wasm|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERR ' + e));
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };

    await page.goto(base + '/');
    await page.waitForTimeout(400);
    await shot('home');
    ok(await page.locator('.step').count() >= 7, 'главная: ступени пути видны');

    const bad = await page.evaluate(() => window.__vs.BOOK.map(([n, l]) => { const g = new Chess(); for (const s of l.split(' ')) { if (!g.move(s)) return n + ' ' + s; } return null; }).filter(Boolean));
    ok(bad.length === 0, 'все дебюты из базы легальны ' + bad.join(','));

    const parse = await page.evaluate(() => {
      const v = window.__vs; const g = new Chess();
      const typed = ['e4', 'Кf3', 'Nf3', 'кf3', 'e2e4', 'Кс3', '0-0'].map(x => v.matchMove(g, v.normalizeTyped(x)).map(m => m.san).join('|'));
      const sp = ['конь эф три', 'пешка е четыре', 'короткая рокировка', 'ферзь аш пять', 'дэ два дэ четыре'].map(x => v.parseSpoken(x));
      return { typed, sp, speech: ['Nf3', 'exd5', 'O-O', 'e8=Q+', 'Qxf7#'].map(v.sanSpeech) };
    });
    ok(JSON.stringify(parse.typed) === JSON.stringify(['e4', 'Nf3', 'Nf3', 'Nf3', 'e4', 'Nc3', '']), 'разбор записи хода: ' + parse.typed);
    ok(JSON.stringify(parse.sp) === JSON.stringify(['Nf3', 'e4', 'O-O', 'Qh5', 'd2d4']), 'разбор фразы: ' + parse.sp);
    ok(parse.speech[0] === 'конь эф три' && parse.speech[4].endsWith('мат'), 'озвучка хода: ' + parse.speech.join(' / '));

    for (const label of ['Цвет поля', 'Диагонали', 'Маршрут коня', 'Бьёт ли фигура']) {
      await page.click(`.step:has-text("${label}")`);
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(250);
        const nx = page.locator('#nx');
        if (await nx.count()) { await nx.click(); continue; }
        await page.locator('.opts .btn').first().click();
      }
      const score = +(await page.textContent('#sc')) + +(await page.textContent('#wr'));
      ok(score >= 3, `${label}: ответы засчитываются (${score})`);
      await page.click('#back');
    }

    await page.click('.step:has-text("Запомни позицию")');
    await shot('memory');
    await page.waitForTimeout(5800);
    for (let i = 0; i < 3; i++) { await page.locator('.opts .btn').first().click(); await page.waitForTimeout(1700); }
    ok(/из 3/.test(await page.textContent('#qz')), 'запомни позицию: итог раунда');
    await page.click('#hm');

    await page.click('.step:has-text("Партия в уме")');
    await page.click('#pace button[data-p="0"]');
    for (let i = 0; i < 5; i++) { await page.click('#go'); await page.waitForTimeout(80); }
    await shot('mental');
    for (let i = 0; i < 3; i++) { await page.locator('.opts .btn').first().click(); await page.waitForTimeout(1700); }
    ok(/из 3/.test(await page.textContent('#qz')), 'партия в уме: итог раунда');
    await page.click('#hm');

    await page.click('.step:has-text("Партия вслепую")');
    await page.click('#lv button[data-l="1"]'); await page.click('#cl button[data-c="w"]'); await page.click('#md button[data-k="empty"]');
    await page.click('#start'); await page.waitForTimeout(200);
    await page.fill('#inp', 'e4'); await page.click('#send'); await page.waitForTimeout(1300);
    await page.click('#kp [data-pc="N"]'); await page.click('#kp [data-f="f"]'); await page.click('#kp [data-r="3"]'); await page.click('#kp [data-c="go"]');
    await page.waitForTimeout(1300);
    const moves = await page.evaluate(() => document.querySelector('#ml').innerText);
    ok(/e4/.test(moves) && /Кf3/.test(moves), 'партия: ход текстом и кнопками — ' + moves.replace(/\s+/g, ' '));
    await page.fill('#inp', 'Кf6'); await page.click('#send'); await page.waitForTimeout(200);
    ok(/нет/.test(await page.textContent('#status')), 'партия: невозможный ход отклонён');
    await shot('game');
    await page.click('#resign'); await page.click('[data-y]'); await page.waitForTimeout(300);
    ok(/1-0|0-1/.test(await page.inputValue('textarea.pgn')), 'партия: сдача и PGN');

    await page.click('#again');
    await page.click('#lv button[data-l="5"]'); await page.click('#cl button[data-c="b"]'); await page.click('#md button[data-k="blind"]');
    await page.click('#start'); await page.waitForTimeout(8000);
    const eng = await page.evaluate(() => [window.__vs.Engine.ready, window.__vs.Engine.failed]);
    const lm = await page.textContent('.lastmove');
    ok(/[a-h1-8]/.test(lm), `движок сделал первый ход: ${lm} (stockfish ready=${eng[0]} failed=${eng[1]})`);
    if (fs.existsSync(SF)) ok(eng[0] && !eng[1], 'Stockfish загрузился под CSP');
    await shot('game-blind');

    const m = await (await fetch(base + '/metrics')).json();
    ok(m.opens_total >= 1 && m.games_total >= 1 && m.drills_total >= 2, 'счётчики получили события: ' + JSON.stringify(m));
    ok(errs.length === 0, 'ошибок в консоли нет ' + errs.join(' | '));
  } catch (e) {
    failed++; console.log('  FAIL ' + (e && e.stack || e));
  } finally {
    await browser.close();
    srv.kill('SIGTERM');
  }
  console.log(failed ? `БРАУЗЕР: ${failed} провал(ов)` : 'БРАУЗЕР: всё зелёное');
  process.exit(failed ? 1 : 0);
})();
