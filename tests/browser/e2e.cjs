// Прогон всех режимов в браузере через настоящий serve.py (с CSP), телефон 390×844.
// Запуск: node tests/browser/e2e.cjs   (нужен playwright из package.json; Stockfish отдаёт сам serve.py)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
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
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const external = [];
    ctx.on('request', r => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol !== 'data:' && u.protocol !== 'blob:') external.push(u.host); });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERR ' + e));
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };

    await page.goto(base + '/');
    await page.waitForTimeout(400);
    await shot('home');
    ok(await page.locator('.step[data-run]').count() === 9, 'главная: 9 ступеней пути');
    ok(await page.locator('.hero').count() === 1, 'новый человек видит блок «с чего начать»');
    const heroBtn = await page.locator('#start1').boundingBox();
    ok(heroBtn && heroBtn.y + heroBtn.height < 844, 'главная кнопка видна без прокрутки');

    // координаты: тап по полю
    await page.click('#start1');
    for (let i = 0; i < 6; i++) {
      const tg = await page.textContent('#tg');
      await page.click(`#cb [data-sq="${i % 3 === 2 ? 'a1' : tg}"]`);
      await page.waitForTimeout(800);
    }
    const sc = +(await page.textContent('#sc')), wr = +(await page.textContent('#wr'));
    ok(sc >= 3 && sc + wr === 6, `координаты: тапы засчитываются (${sc} верно, ${wr} ошибок)`);
    await shot('coords');
    await page.click('#back');
    ok(await page.locator('.hero').count() === 1, 'незаконченный спринт не считается за подход');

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

    const few = await page.evaluate(() => { let bad = 0; for (let n = 0; n < 2000; n++) { const m = n % 2 ? { a1: { type: 'r', color: 'w' }, h8: { type: 'k', color: 'b' } } : { a1: { type: 'r', color: 'w' }, b1: { type: 'r', color: 'w' }, h8: { type: 'k', color: 'b' } }; if (window.__vs.memoryQuestions(s => m[s] || null).length !== 3) bad++; } return bad; });
    ok(few === 0, `запомни позицию: всегда 3 вопроса, даже при 2–3 фигурах (сбоев ${few} из 2000)`);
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

    // слепая задача: решаем по известному решению
    await page.click('.step:has-text("Слепые задачи")');
    await page.waitForTimeout(300);
    const pz = await page.evaluate(() => window.__vs.puzzle);
    ok(pz && pz.mates.length >= 1, 'задача: позиция с матом в 1 построена ' + (pz && pz.fen));
    await shot('puzzle');
    await page.fill('#inp', 'a1a2'); await page.click('#send');
    await page.fill('#inp', pz.mates[0]); await page.click('#send'); await page.waitForTimeout(300);
    ok(/Мат/.test(await page.textContent('#status')), 'задача: мат засчитан — ' + await page.textContent('#status'));
    // мат в 2: неверный первый ход, ключ, ответ чёрных, мат
    await page.click('#pk button[data-k="2"]'); await page.waitForTimeout(300);
    const p2z = await page.evaluate(() => window.__vs.puzzle);
    ok(p2z && p2z.key && /^[^ ]+ w - - 0 1$/.test(p2z.fen), 'мат в 2: задача из набора ' + (p2z && p2z.fen));
    const wrong = await page.evaluate(k => window.__vs.pzGame.moves().find(m => m !== k && !/#/.test(m)), p2z.key);
    await page.fill('#inp', wrong); await page.click('#send'); await page.waitForTimeout(200);
    ok(/защит/.test(await page.textContent('#status')), `мат в 2: ход ${wrong} не засчитан — ` + await page.textContent('#status'));
    await page.fill('#inp', p2z.key); await page.click('#send'); await page.waitForTimeout(300);
    ok(/Верно/.test(await page.textContent('#status')) && await page.isVisible('#pzline'), 'мат в 2: ключ принят, чёрные ответили — ' + await page.textContent('#pzline'));
    await shot('puzzle-mate2');
    const fin = await page.evaluate(() => { const g = window.__vs.pzGame; return g.moves().find(m => { g.move(m); const ok = g.in_checkmate(); g.undo(); return ok; }); });
    await page.fill('#inp', fin); await page.click('#send'); await page.waitForTimeout(300);
    ok(/Мат! Решено/.test(await page.textContent('#status')), 'мат в 2: решено — ' + await page.textContent('#pzline'));
    const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('vslepuyu_v1')));
    ok(st2.settings.pzKind === 2 && st2.m2seen.length === 1 && st2.levels.puzzle2 === 1, 'мат в 2: прогресс сохранён (вид, решённые, уровень)');
    // регресс solution-line-diverges-from-played: решение после ответа чёрных — от сыгранной линии
    await page.click('#again'); await page.waitForTimeout(300);
    const p3z = await page.evaluate(() => window.__vs.puzzle);
    await page.fill('#inp', p3z.key); await page.click('#send'); await page.waitForTimeout(300);
    const played = (await page.textContent('#pzline')).replace('Ходы: ', '');
    await page.click('#skip'); await page.waitForTimeout(200);
    const solTxt = await page.textContent('#status');
    const onBoard = await page.evaluate(() => { const g = window.__vs.pzGame; return g.history().length; });
    ok(solTxt.includes(played) && onBoard === 2, `мат в 2: решение продолжает сыгранное (${played}) — ${solTxt}`);
    // переключение вида после ошибки засчитывает задачу нерешённой
    await page.click('#again'); await page.waitForTimeout(300);
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('vslepuyu_v1')).puzzles.tried);
    const idx0 = await page.evaluate(() => window.__vs.puzzle.idx);
    await page.click('#pk button[data-k="2"]'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => window.__vs.puzzle.idx) === idx0, 'мат в 2: нажатие активного вида не меняет задачу');
    await page.fill('#inp', 'a1a2'); await page.click('#send');
    await page.click('#pk button[data-k="1"]'); await page.waitForTimeout(200);
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('vslepuyu_v1')).puzzles.tried);
    ok(after === before + 1, `переключение вида после ошибки — задача не решена (${before} → ${after})`);
    await page.click('#back');

    await page.click('.step:has-text("Партия вслепую")');
    await page.click('#lv button[data-l="1"]'); await page.click('#cl button[data-c="w"]'); await page.click('#md button[data-k="empty"]');
    await page.click('#start'); await page.waitForTimeout(200);
    await page.fill('#inp', 'e4'); await page.click('#send'); await page.waitForTimeout(1300);
    // регресс (ревью 22.12): медаль слепой игры — по самому видимому режиму за партию
    const vm = () => page.evaluate(() => JSON.parse(localStorage.getItem('vslepuyu_v1')).cur.vmin);
    ok(await vm() === 1, 'партия на пустой доске: самый видимый режим — «Пустая доска»');
    await page.click('#vis'); await page.click('#vis'); await page.click('#vis'); await page.waitForTimeout(100);
    ok(await vm() === 0, 'показал доску хоть раз — партия уже не «вслепую»');
    await page.click('#vis'); await page.waitForTimeout(100);   // обратно на пустую доску
    await page.click('#kp [data-pc="N"]'); await page.click('#kp [data-f="f"]'); await page.click('#kp [data-r="3"]'); await page.click('#kp [data-c="go"]');
    await page.waitForTimeout(1300);
    const moves = await page.evaluate(() => document.querySelector('#ml').innerText);
    ok(/e4/.test(moves) && /Кf3/.test(moves), 'партия: ход текстом и кнопками — ' + moves.replace(/\s+/g, ' '));
    await page.fill('#inp', 'Кf6'); await page.click('#send'); await page.waitForTimeout(200);
    ok(/нет/.test(await page.textContent('#status')), 'партия: невозможный ход отклонён');
    await shot('game');
    // выход сохраняет партию, продолжение восстанавливает ходы
    await page.click('#back'); await page.waitForTimeout(200);
    ok(await page.locator('#resume').count() === 1, 'главная: карточка «Незаконченная партия»');
    await page.reload(); await page.waitForTimeout(300);
    await page.click('#resume'); await page.waitForTimeout(300);
    const moves2 = await page.evaluate(() => document.querySelector('#ml').innerText);
    ok(moves2.replace(/\s+/g, ' ') === moves.replace(/\s+/g, ' '), 'партия продолжилась после перезагрузки: ' + moves2.replace(/\s+/g, ' '));
    await page.click('#resign'); await page.click('[data-y]'); await page.waitForTimeout(300);
    ok(/1-0|0-1/.test(await page.inputValue('textarea.pgn')), 'партия: сдача и PGN');

    await page.click('#again');
    await page.click('#lv button[data-l="5"]'); await page.click('#cl button[data-c="b"]'); await page.click('#md button[data-k="blind"]');
    await page.click('#start'); await page.waitForTimeout(8000);
    const eng = await page.evaluate(() => [window.__vs.Engine.ready, window.__vs.Engine.failed]);
    const lm = await page.textContent('.lastmove');
    ok(/[a-h1-8]/.test(lm), `движок сделал первый ход: ${lm} (stockfish ready=${eng[0]} failed=${eng[1]})`);
    ok(eng[0] && !eng[1], 'Stockfish (WASM) со своего сервера загрузился под CSP');
    await shot('game-blind');

    // прогресс: карта слабых полей появилась после координат
    await page.click('#hm').catch(() => {});
    await page.goto(base + '/'); await page.waitForTimeout(200);
    await page.click('#prog'); await page.waitForTimeout(200);
    ok(await page.locator('.board .heat0, .board .heat1, .board .heat2, .board .heat3').count() > 0, 'прогресс: карта полей');
    await shot('progress');
    // язык: английский и узбекский
    await page.click('#back');
    await page.selectOption('#lang', 'en'); await page.waitForTimeout(200);
    ok(/Blindfold chess trainer/.test(await page.textContent('header')), 'язык EN: шапка переведена');
    ok(await page.locator('.step:has-text("Knight routes")').count() === 1, 'язык EN: ступени переведены');
    await shot('home-en');
    await page.selectOption('#lang', 'uz'); await page.waitForTimeout(200);
    ok(/Taxtasiz shaxmat/.test(await page.textContent('header')), 'язык UZ: шапка переведена');
    const cyr = await page.evaluate(() => (document.querySelector('#app').innerText.match(/[А-Яа-яЁё]+/g) || []).join(' '));
    ok(cyr === '', 'язык UZ: на главной нет русских слов ' + cyr);
    await page.selectOption('#lang', 'ru');
    // импорт мусора не ломает прогресс
    const san = await page.evaluate(() => { const lv = window.__vs.sanitizeState({ settings: { level: 99 }, cur: { sans: ['e4'], me: 'w', lvl: 2.5 } }); if (lv.settings.level !== 3 || lv.cur !== null) return ['level']; const s = window.__vs.sanitizeState({ settings: { lang: 'xx', level: 2.5 }, log: { constructor: 5, '2026-01-01': { color: 'x' } }, cur: { sans: [1], me: 'w', lvl: 1 }, sq: { e4: [1, -1] } }); return [s.settings.lang, s.settings.level, Object.keys(s.log).length, s.cur, Object.keys(s.sq).length]; });
    ok(JSON.stringify(san) === JSON.stringify(['', 3, 1, null, 0]), 'импорт: чужие поля отброшены ' + JSON.stringify(san));
    // компьютер
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + '/'); await page.waitForTimeout(200);
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.homegrid')).gridTemplateColumns.split(' ').length);
    ok(cols === 2, 'компьютер: главная в две колонки');
    await shot('desk-home');
    await page.click('.step:has-text("Партия вслепую")'); await page.click('#md button[data-k="full"]'); await page.click('#start'); await page.waitForTimeout(200);
    if (await page.locator('[data-y]').count()) await page.click('[data-y]');
    await page.waitForTimeout(400);
    const gcols = await page.evaluate(() => getComputedStyle(document.querySelector('.gwrap')).gridTemplateColumns.split(' ').length);
    ok(gcols === 2, 'компьютер: партия — доска слева, ввод справа');
    await shot('desk-game');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    ok(!overflow, 'компьютер: нет горизонтальной прокрутки');
    await page.setViewportSize({ width: 360, height: 640 });
    const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    ok(!overflow2, 'телефон 360: нет горизонтальной прокрутки');

    // PWA: манифест, иконки, офлайн после первого открытия
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const p2 = await ctx2.newPage();
    await p2.goto(`http://localhost:${PORT}/`);
    const swOk = await p2.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    ok(swOk, 'PWA: сервис-воркер установлен');
    await p2.waitForTimeout(500);
    await ctx2.setOffline(true);
    await p2.reload(); await p2.waitForTimeout(400);
    ok(await p2.locator('.step[data-run]').count() === 9, 'PWA: без сети открывается и работает');
    // WASM не скачался — движок сам переходит на asm.js
    const ctx3 = await browser.newContext({ serviceWorkers: 'block' });
    await ctx3.route('**/stockfish.wasm', r => r.abort());
    const p3 = await ctx3.newPage(); await p3.goto(base + '/');
    const fb = await p3.evaluate(async () => { const E = window.__vs.Engine; E.init(); for (let i = 0; i < 300 && !E.ready && !E.failed; i++) await new Promise(r => setTimeout(r, 100)); return [E.ready, E.failed, E.asm]; });
    ok(fb[0] && !fb[1] && fb[2], 'Stockfish: без .wasm перешёл на asm.js ' + JSON.stringify(fb));
    await ctx3.close();
    // Stockfish офлайн: первая партия кладёт движок в кэш, без сети он грузится оттуда
    await ctx2.setOffline(false); await p2.reload(); await p2.waitForTimeout(300);
    const sfOn = await p2.evaluate(async () => { const E = window.__vs.Engine; E.init(); for (let i = 0; i < 100 && !E.ready && !E.failed; i++) await new Promise(r => setTimeout(r, 100)); return E.ready && !E.failed; });
    ok(sfOn, 'Stockfish: загрузился в чистом браузере');
    const cached = await p2.evaluate(async () => { for (let i = 0; i < 100; i++) { if (await caches.match('/stockfish/stockfish.wasm', { ignoreSearch: true }) && await caches.match('/stockfish/stockfish.wasm.js', { ignoreSearch: true })) return true; await new Promise(r => setTimeout(r, 100)); } return false; });
    ok(cached, 'Stockfish: движок (wasm.js + wasm) в офлайн-кэше');
    await ctx2.setOffline(true); await p2.reload(); await p2.waitForTimeout(300);
    const sfOff = await p2.evaluate(async () => { const E = window.__vs.Engine; E.init(); for (let i = 0; i < 100 && !E.ready && !E.failed; i++) await new Promise(r => setTimeout(r, 100)); return E.ready && !E.failed && await E.best('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 20, 200); });
    ok(typeof sfOff === 'string' && /^[a-h][1-8]/.test(sfOff), 'Stockfish без сети: из кэша, ответ ' + sfOff);
    await ctx2.setOffline(false);
    const man = await p2.evaluate(() => fetch('/manifest.webmanifest').then(r => r.json()));
    ok(man.icons.length >= 2 && man.display === 'standalone', 'PWA: манифест с иконками');
    await ctx2.close();

    const m = await (await fetch(base + '/metrics')).json();
    ok(m.opens_total >= 1 && m.games_total >= 1 && m.drills_total >= 3, 'счётчики получили события: ' + JSON.stringify(m));
    ok(errs.length === 0, 'ошибок в консоли нет ' + errs.join(' | '));
    ok(external.length === 0, 'нет запросов на чужие сайты ' + [...new Set(external)].join(', '));
    const sfh = await fetch(base + '/stockfish/stockfish.wasm', { headers: { 'Accept-Encoding': 'gzip' } });
    ok(sfh.ok && sfh.headers.get('content-type') === 'application/wasm', 'сервер отдаёт stockfish.wasm (' + sfh.headers.get('content-type') + ')');
  } catch (e) {
    failed++; console.log('  FAIL ' + (e && e.stack || e));
  } finally {
    await browser.close();
    srv.kill('SIGTERM');
  }
  console.log(failed ? `БРАУЗЕР: ${failed} провал(ов)` : 'БРАУЗЕР: всё зелёное');
  process.exit(failed ? 1 : 0);
})();
