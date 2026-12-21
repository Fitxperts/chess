// Установка и работа без сети глазами покупателя: первый визит → режим полёта → всё работает.
// Плюс: кнопка «Установить», звук, разбор голосовых ходов, встроенный движок не подвешивает экран.
// Запуск: node tests/browser/pwa.cjs   (через настоящий serve.py с CSP, телефон 390×844)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 20000 + Math.floor(Math.random() * 2000);
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };

async function waitUp(url) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(1000) }); if (r.ok) return; } catch (e) { /* ещё стартует */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('serve.py не поднялся');
}

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'inherit' });
  const base = `http://localhost:${PORT}`;   // localhost: сервис-воркеру нужен защищённый адрес
  const browser = await chromium.launch();
  try {
    await waitUp(base + '/health');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERR ' + e));

    // ---------- первый визит: сервис-воркер скачивает всё для работы без сети ----------
    await page.goto(base + '/');
    await page.waitForSelector('#start1');
    let st = null;
    for (let i = 0; i < 60; i++) {
      st = await page.evaluate(() => window.__vs.pwaAsk('status'));
      if (st && st.cached >= st.total) break;
      await page.waitForTimeout(500);
    }
    ok(st && st.total >= 20 && st.cached === st.total, `первый визит: для работы без сети скачано ${st && st.cached} из ${st && st.total} файлов`);

    // ---------- установка: своя кнопка ----------
    ok(await page.locator('#instbar').count() === 0, 'на компьютере без события установки плашка не навязывается');
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    ok(await page.locator('#instbar #inst').count() === 1, 'браузер готов ставить приложение → на главной плашка с кнопкой «Установить»');
    await page.click('#inst'); await page.waitForTimeout(200);
    ok(await page.evaluate(() => window.__prompted === 1), 'кнопка «Установить» вызывает системное окно установки');
    ok(await page.locator('#instbar').count() === 0, 'после установки плашка исчезла');
    await page.click('#set'); await page.waitForTimeout(600);
    ok(/Всё скачано/.test(await page.textContent('#offst')), 'настройки: «Всё скачано… работает без сети»');
    ok(await page.locator('#s_snd').count() === 1, 'настройки: переключатель звуков');
    await page.click('#back');

    // ---------- режим полёта ----------
    await ctx.setOffline(true);
    await page.reload(); await page.waitForSelector('.step[data-run]', { timeout: 10000 });
    ok(await page.locator('.step[data-run]').count() === 9, 'без сети: главная открывается, 9 ступеней');
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Onest') && document.fonts.check('16px Unbounded'); });
    ok(fonts, 'без сети: шрифты на месте');

    // каталог: все 6 разделов и задача из «Тактики»
    await page.click('#cat'); await page.waitForSelector('.tab');
    const secs = await page.evaluate(async () => { const out = []; for (const s of window.__vs.CATALOG) { try { const tp = await window.__vs.loadSection(s.id); if (!tp || !Object.keys(tp).length) out.push(s.id); } catch (e) { out.push(s.id); } } return out; });
    ok(secs.length === 0, 'без сети: все 6 разделов задач открываются ' + secs.join(','));
    await page.click('.tab[data-s="tactics"]'); await page.waitForSelector('.tcard');
    await page.click('.tcard'); await page.waitForSelector('.tcell', { timeout: 8000 }).catch(() => {});
    ok(await page.locator('.tcell').count() > 10, 'без сети: тема «Тактики» открывается со списком задач');
    await page.click('#go'); await page.waitForSelector('[data-sq]', { timeout: 8000 }).catch(() => {});
    ok(await page.locator('[data-sq]').count() === 64, 'без сети: задача открывается с доской');
    await page.goto(base + '/'); await page.waitForSelector('.step[data-run]');

    // партия на сильном уровне: Stockfish из кэша
    await page.click('.step[data-run="game"]');
    await page.click('#lv button[data-l="5"]'); await page.click('#cl button[data-c="w"]'); await page.click('#md button[data-k="empty"]');
    await page.click('#start'); await page.waitForTimeout(200);
    await page.fill('#inp', 'e4'); await page.click('#send');
    await page.waitForFunction(() => /[a-hO]/.test((document.querySelector('.lastmove') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const eng = await page.evaluate(() => [window.__vs.Engine.ready, window.__vs.Engine.failed, (document.querySelector('.lastmove') || {}).textContent || '']);
    ok(eng[0] && !eng[1] && /[a-h1-8]/.test(eng[2]), `без сети: Stockfish отвечает на ход (${eng[2].trim()})`);
    await page.click('#resign'); await page.click('[data-y]'); await page.waitForTimeout(200);

    // партия на уровне 2: встроенный движок в отдельном потоке, экран не замирает
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });   // телефон вчетверо медленнее
    await page.click('#again');
    await page.click('#lv button[data-l="2"]'); await page.click('#cl button[data-c="w"]');
    await page.click('#start'); await page.waitForTimeout(300);
    await page.evaluate(() => { window.__gap = 0; let last = performance.now(); const tick = () => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; window.__raf = requestAnimationFrame(tick); }; tick(); });
    await page.fill('#inp', 'e4'); await page.click('#send');
    await page.waitForFunction(() => /[a-hO]/.test((document.querySelector('.lastmove') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
    await page.fill('#inp', 'Кf3'); await page.click('#send');
    await page.waitForFunction(() => document.querySelector('#ml').innerText.trim().split(/\s+/).length >= 4, null, { timeout: 30000 }).catch(() => {});
    const gap = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return Math.round(window.__gap); });
    const ml = await page.evaluate(() => document.querySelector('#ml').innerText.replace(/\s+/g, ' '));
    ok(/e4/.test(ml) && /Кf3/.test(ml) && ml.split(' ').length >= 4, 'без сети: встроенный движок отвечает — ' + ml);
    ok(gap < 400, `экран не замирает, пока думает встроенный движок (самая длинная пауза ${gap} мс на медленном телефоне)`);
    const worker = await page.evaluate(() => !!window.__vs.Builtin.worker && !window.__vs.Builtin.failed);
    ok(worker, 'встроенный движок считает в отдельном потоке');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    // звук: ход, взятие, шах, верно, неверно
    const snd = await page.evaluate(() => {
      const S = window.__vs.Sound; const c = S.ac(); if (!c) return 'нет AudioContext';
      let n = 0; const o = c.createOscillator.bind(c); c.createOscillator = () => { n++; return o(); };
      for (const k of ['move', 'capture', 'check', 'ok', 'bad', 'end']) S.play(k);
      const on = n; window.__vs.state().settings.sound = false; S.play('ok'); const off = n - on; window.__vs.state().settings.sound = true;
      return on >= 9 && off === 0 ? 'ok' : `звучит ${on}, при выключенном ${off}`;
    });
    ok(snd === 'ok', 'звуки хода, взятия, шаха, «верно», «неверно» играют и выключаются в настройках — ' + snd);

    // разбор голоса: то, что на деле выдаёт распознаватель
    const voice = await page.evaluate(() => {
      const V = window.__vs; const out = [];
      const pos = { start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ital: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', two: 'r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1', cap: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2' };
      const cases = [
        ['start', ['конь эф три'], 'Nf3'], ['start', ['конь f3'], 'Nf3'], ['start', ['Конь F 3'], 'Nf3'], ['start', ['конь эх три', 'конь эф три'], 'Nf3'],
        ['start', ['NF3'], 'Nf3'], ['start', ['е4'], 'e4'], ['start', ['е 4'], 'e4'], ['start', ['пешка е четыре'], 'e4'], ['start', ['е2 е4'], 'e4'], ['start', ['e2-e4'], 'e4'], ['start', ['и два и четыре'], 'e4'],
        ['start', ['д4'], 'd4'], ['start', ['дэ четыре'], 'd4'], ['start', ['конь на цэ три'], 'Nc3'], ['start', ['лошадь а три'], 'Na3'], ['start', ['конь аш три'], 'Nh3'], ['start', ['же 3'], 'g3'],
        ['ital', ['короткая рокировка'], 'O-O'], ['ital', ['рокировка'], 'O-O'], ['ital', ['слон бьёт эф семь'], 'Bxf7+'], ['ital', ['слон берёт f7'], 'Bxf7+'], ['ital', ['конь бьёт е5'], 'Nxe5'], ['ital', ['конь же пять'], 'Ng5'],
        ['ital', ['цэ три'], 'c3'], ['ital', ['ферзь е два'], 'Qe2'], ['ital', ['король эф один'], 'Kf1'], ['ital', ['ладья эф один'], 'Rf1'], ['ital', ['лодья f1'], 'Rf1'],
        ['two', ['длинная рокировка'], 'O-O-O'], ['two', ['ноль ноль ноль'], 'O-O-O'], ['two', ['ладья дэ один'], 'Rd1'], ['cap', ['е бьёт дэ пять'], 'exd5'], ['cap', ['пешка берёт d5'], 'exd5'], ['cap', ['е5'], 'e5'],
        ['start', ['knight f3'], 'Nf3'], ['start', ['night f three'], 'Nf3'], ['start', ['e four'], 'e4'], ['ital', ['bishop takes f7'], 'Bxf7+'], ['ital', ['castle'], 'O-O'],
      ];
      for (const [p, alts, want] of cases) { const r = V.voicePick(new Chess(pos[p]), alts); const got = r.move ? r.move.san : r.choices ? 'выбор:' + r.choices.map(m => m.san).join('/') : 'не понял'; if (got !== want) out.push(`«${alts[0]}» → ${got}, ждали ${want}`); }
      // неоднозначное — не угадываем, а даём выбрать
      const amb = V.voicePick(new Chess('4k3/8/8/8/8/8/4K3/R6R w - - 0 1'), ['ладья дэ один']);
      if (!(amb.choices && amb.choices.length === 2) ) out.push('две ладьи на d1: ждали выбор из двух, получили ' + JSON.stringify(amb.move ? amb.move.san : amb));
      const none = V.voicePick(new Chess(pos.start), ['привет как дела']);
      if (!none.none) out.push('посторонняя фраза не должна становиться ходом');
      const bad = V.voicePick(new Chess(pos.start), ['конь эф шесть']);
      if (bad.move) out.push('«конь эф шесть» за белых: такого хода нет, а сделан ' + bad.move.san);
      // ревью 22.12: невозможный или неточный ход не подменяется другим
      const at = (fen, ...san) => { const g = new Chess(fen); san.forEach(m => g.move(m)); return g; };
      const show = r => r.move ? r.move.san : r.choices ? 'выбор:' + r.choices.map(m => m.san).join('/') : 'нет';
      const st = pos.start;
      for (const [g, alts, want] of [
        [at(st, 'e4', 'e6'), ['е четыре'], 'нет'], [at(st, 'e4', 'e5'), ['король е один'], 'нет'], [at(st, 'Nc3', 'e5'), ['ладья а один'], 'нет'], [at(st, 'h3', 'e5'), ['конь же один эф четыре'], 'нет'],
        [at('8/8/8/8/2K5/8/3Q4/7k w - - 0 1'), ['королева дэ пять'], 'Qd5+'], [at(st, 'e4', 'e5'), ['королева е два'], 'Qe2'],
        [at('3q3k/8/2N5/8/8/8/8/3Q2K1 w - - 0 1'), ['конь бьёт ферзя дэ восемь'], 'Nxd8'], [at('r6k/8/8/8/8/8/6B1/R5K1 w - - 0 1'), ['слон бьёт ладью на а восемь'], 'Bxa8'],
        [at('k7/8/8/8/2p5/1P6/8/K7 w - - 0 1'), ['Bc4'], 'нет'], [at(st, 'e4', 'e5', 'd4', 'd5'), ['дэ четыре', 'бэ четыре'], 'выбор:b4'],
        [at('8/4P2k/8/8/8/8/8/6K1 w - - 0 1'), ['е восемь'], 'выбор:e8=Q/e8=R/e8=B/e8=N'], [at('8/4P2k/8/8/8/8/8/6K1 w - - 0 1'), ['е восемь конь'], 'e8=N'],
        [at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), ['рокировка'], 'выбор:O-O/O-O-O'], [at(st), [''], 'нет'],
      ]) { const got = show(V.voicePick(g, alts)); if (got.split('/').sort().join('/') !== want.split('/').sort().join('/')) out.push(`«${alts[0]}» → ${got}, ждали ${want}`); }
      if (V.voicePick(at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), ['ладья на длинную']).move) out.push('«ладья на длинную» не должна становиться рокировкой');
      return [cases.length + 15, out];
    });
    ok(voice[1].length === 0, `голос: ${voice[0]} фраз распознавателя разобраны в верные ходы ${voice[1].slice(0, 4).join('; ')}`);

    // партия: ход касанием по видимой доске (фигура → поле)
    await page.goto(base + '/'); await page.waitForSelector('.step[data-run]');
    await page.click('.step[data-run="game"]'); await page.click('#md button[data-k="full"]'); await page.click('#lv button[data-l="1"]'); await page.click('#cl button[data-c="w"]');
    await page.click('#start'); await page.waitForTimeout(200);
    if (await page.locator('[data-y]').count()) await page.click('[data-y]');   // незаконченная партия с уровня 2
    await page.waitForSelector('#gb');
    await page.click('#gb [data-sq="e2"]'); await page.waitForTimeout(100);
    ok(await page.locator('#gb .sq.dot').count() === 2, 'партия: касание пешки e2 показывает два возможных поля');
    await page.click('#gb [data-sq="e4"]');
    await page.waitForFunction(() => document.querySelector('#ml').innerText.trim().split(/\s+/).length >= 2, null, { timeout: 15000 }).catch(() => {});
    ok(/e4/.test(await page.evaluate(() => document.querySelector('#ml').innerText)), 'партия: ход e2–e4 касанием сделан, соперник ответил');
    await page.click('#resign'); await page.click('[data-y]'); await page.waitForTimeout(200);

    // ход в чужую очередь голосом: распознаватель ответил, пока думает соперник
    await page.goto(base + '/'); await page.evaluate(() => { window.webkitSpeechRecognition = function () { window.__rec = this; this.start = () => this.onstart && this.onstart(); this.stop = this.abort = () => {}; }; window.SpeechRecognition = window.webkitSpeechRecognition; });
    await page.click('.step[data-run="game"]'); await page.click('#start'); await page.waitForSelector('#gb');
    await page.click('#mic');
    await page.evaluate(() => { document.querySelector('#gb [data-sq="e2"]').click(); document.querySelector('#gb [data-sq="e4"]').click(); window.__rec.onresult({ results: [[{ transcript: 'е пять' }]] }); });
    await page.waitForTimeout(2500);
    const turn = await page.evaluate(() => window.__vs.state().cur.sans);
    ok(turn.length === 2 && turn[0] === 'e4', 'голос не ходит за соперника, пока тот думает: ' + turn.join(' '));

    // встроенный движок на глубине 3 отвечает за секунды даже в сложной позиции
    const ms = await page.evaluate(async () => { const t0 = performance.now(); const m = await window.__vs.Builtin.move('r2q1rk1/ppp2ppp/2npbn2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 6 8', 4, 10); return m ? Math.round(performance.now() - t0) : -1; });
    ok(ms > 0 && ms < 5000, `встроенный движок укладывается в предел времени (${ms} мс)`);

    // школа: «Назад» до загрузки задач — без ошибок
    await page.goto(base + '/'); await page.waitForSelector('#school'); await page.evaluate(() => { document.querySelector('#school').click(); document.querySelector('#back').click(); }); await page.waitForTimeout(500);

    // школа: 6 уровней, в каждом уроки с задачами своего диапазона Эло (без сети)
    await page.goto(base + '/'); await page.waitForSelector('#school');
    const school = await page.evaluate(async () => {
      const V = window.__vs; const all = await V.schoolLoad(); const out = [];
      for (const lv of V.SCHOOL) { if (lv.course) continue;
        let lessons = 0;
        lv.lessons.forEach((x, k) => { const it = V.schoolItems(lv, all, k); if (it.length >= 3) lessons++; else out.push(lv.id + ':' + x.join('.') + '=' + it.length);
          for (const p of it) { if (!(p.rating >= lv.lo && p.rating < lv.hi)) out.push('не тот уровень ' + p.id); const g = new Chess(p.fen + ' 0 1'); for (const u of p.moves) if (!g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })) { out.push('ход ' + p.id); break; } } });
        if (lessons < 10) out.push(lv.id + ': уроков ' + lessons);
      }
      return out;
    });
    ok(school.length === 0, 'школа: на каждом из 5 уровней после правил не меньше 10 уроков, задачи своего Эло и решаются ' + school.slice(0, 5).join(', '));
    await page.click('#school'); await page.waitForSelector('#scl .step');
    ok(await page.locator('#scl .step').count() === 6, 'школа: 6 уровней на экране');
    await page.click('#scl .step[data-lv="2"]'); await page.waitForSelector('#slgo');
    ok(await page.locator('.step[data-n]').count() >= 10, 'школа: уровень «Любитель» открывается со списком уроков');
    await page.click('#slgo'); await page.waitForSelector('[data-sq]', { timeout: 8000 }).catch(() => {});
    ok(await page.locator('[data-sq]').count() === 64, 'школа: первый урок открывает задачу с доской');

    await ctx.setOffline(false);
    ok(errs.length === 0, 'ошибок в консоли нет ' + errs.slice(0, 3).join(' | '));
  } catch (e) {
    failed++; console.log('  FAIL исключение: ' + (e && e.stack || e));
  } finally {
    await browser.close(); srv.kill();
    try { fs.rmSync(data, { recursive: true, force: true }); } catch (e) { /* временная папка */ }
  }
  if (failed) { console.log(`PWA: провалов ${failed}`); process.exit(1); }
  console.log('PWA: всё зелёное');
})();
