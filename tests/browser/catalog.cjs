// Задачи по темам, «Собери звёзды», «Шах», слепые виды, штурм, работа над ошибками — в Chromium через serve.py (с CSP).
// Запуск: node tests/browser/catalog.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 20000 + Math.floor(Math.random() * 2000);
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failed++; console.log('  FAIL ' + msg); } };

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'vsc-'));
  const srv = spawn('python3', ['-I', path.join(ROOT, 'serve.py')], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${PORT}`;
  const browser = await chromium.launch();
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch (e) { /* стартует */ } await new Promise(r => setTimeout(r, 100)); }
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    p.on('pageerror', e => errs.push('PAGEERR ' + e));
    await p.goto(base + '/');
    await p.click('#cat'); await p.waitForSelector('.tcard');
    ok(await p.locator('.tab').count() === 6, 'каталог: 6 разделов');
    ok(await p.locator('.tcard').count() === 14, '«Шахматы с нуля»: 14 тем (с курсом, разменами, «спаси фигуру», матом тяжёлыми)');

    // все задачи легальны, у каждой темы есть задачи
    const [total, bad] = await p.evaluate(async () => {
      const out = []; let n = 0;
      for (const s of window.__vs.CATALOG) {
        const tp = await window.__vs.loadSection(s.id);
        for (const tpc of s.topics) {
          const items = tp[tpc.id]; if (!items || !items.length) out.push('пусто ' + tpc.id);
          for (const it of items || []) {
            n++;
            if (it.gen === 'stars') { if (window.__vs.starsMinMoves(it.p, it.start, it.stars) !== it.limit) out.push(it.id); continue; }
            if (it.gen === 'tap') continue;
            if (it.gen === 'quiz') { const g = new Chess(it.fen + ' 0 1'); const v = window.__vs.seeCap(g, it.hl); if ((v > 0) !== (it.answer === 'yes')) out.push('размен ' + it.id); continue; }
            if (it.gen === 'mateplay') { const g = new Chess(it.fen + ' 0 1'); if (g.in_check() || g.game_over()) out.push('мат-позиция ' + it.id); continue; }
            const g = new Chess(it.fen + ' 0 1'); let okm = true;
            for (const u of it.moves) if (!g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })) { okm = false; break; }
            if (!okm) out.push(it.id);
            if (it.gen === 'check' && !g.in_check()) out.push('нет шаха ' + it.id);
            if (it.goal === 'save' && !noLosingCaptures(g)) out.push('не спасает ' + it.id);
          }
        }
      }
      return [n, out];
    });
    ok(total > 5000 && bad.length === 0, `все ${total} задач решаются заявленными ходами ${bad.slice(0, 5).join(',')}`);
    const det = await p.evaluate(() => JSON.stringify(window.__vs.genStars('n', 5)) === JSON.stringify(window.__vs.genStars('n', 5)));
    ok(det, '«Собери звёзды»: задача N всегда одна и та же');

    // курс «Правила шахмат»: каждое задание решаемо, ответы проверяются правилами
    const cbad = await p.evaluate(async () => {
      const tp = await window.__vs.loadSection('basics'); const out = []; let n = 0;
      const ok = { escape: () => true, castle: m => /[kq]/.test(m.flags), ep: m => m.flags.includes('e'), promo: m => !!m.promotion, pawncap: m => m.piece === 'p' && !!m.captured };
      for (const l of window.__vs.COURSE) {
        const items = window.__vs.courseItems(l.id, tp); if (!items.length) out.push('пустой урок ' + l.id);
        for (const it of items) {
          n++;
          if (it.gen === 'tap') { if (!/^[a-h][1-8]$/.test(it.target)) out.push(it.id); continue; }
          if (it.gen === 'stars') continue;
          if (/(^|\/)[^/]*[pP][^/]*(\/|$)/.test(it.fen.split(' ')[0].split('/').filter((_, k) => k === 0 || k === 7).join('/'))) out.push('пешка на краю ' + it.id);
          const g = new Chess(it.fen + ' 0 1');
          if (it.gen === 'quiz') { const got = g.in_checkmate() ? 'mate' : g.in_stalemate() ? 'stalemate' : 'play'; if (got !== it.answer) out.push(it.id); continue; }
          if (it.pre) g.move({ from: it.moves[0].slice(0, 2), to: it.moves[0].slice(2, 4) });
          const ms = g.moves({ verbose: true });
          if (it.goal && ok[it.goal] && !ms.some(ok[it.goal])) out.push('нет решения ' + it.id);
          if (it.goal === 'escape' && !g.in_check()) out.push('нет шаха ' + it.id);
        }
      }
      return [n, out];
    });
    ok(cbad[0] >= 55 && cbad[1].length === 0, `курс: ${cbad[0]} заданий, все решаемы ${cbad[1].slice(0, 5).join(',')}`);
    await p.click('.tcard[data-t="rules"]'); await p.waitForSelector('#cgo');
    ok(await p.locator('#cl .step').count() === 16, 'курс: 16 уроков');
    await p.click('#cgo'); await p.click('#lgo');
    const tgt = await p.evaluate(() => document.querySelector('.disp').textContent.match(/[a-h][1-8]/)[0]);
    await p.click(`#tb [data-sq="${tgt === 'a1' ? 'h8' : 'a1'}"]`);
    ok(/Попробуй ещё/.test(await p.textContent('#status')), 'курс: неверное поле — подсказка с его названием');
    await p.click(`#tb [data-sq="${tgt}"]`);
    ok(/Верно/.test(await p.textContent('#status')), 'курс: поле ' + tgt + ' найдено касанием');
    await p.click('#back'); await p.click('#back');
    await p.click('#cl .step[data-l="12"]'); await p.click('#lgo'); await p.waitForFunction(() => window.__vs.pp && !window.__vs.pp.busy());
    const cm = await p.evaluate(() => { const g = new Chess(window.__vs.pp.item.fen + ' 0 1'); const m = g.moves({ verbose: true }).find(x => /[kq]/.test(x.flags)); return m.from + m.to; });
    await p.fill('#inp', cm.endsWith('g1') ? '0-0' : '0-0-0'); await p.click('#send');
    ok(/Решено/.test(await p.textContent('#status')), 'курс: рокировка записью 0-0 засчитана');
    await p.click('#bk2'); await p.click('#back');
    await p.click('#cl .step[data-l="15"]'); await p.click('#lgo');
    const ans = await p.evaluate(() => { const b = document.querySelectorAll('#qa button'); return b.length; });
    for (let k = 0; k < ans; k++) { const done = await p.locator('#nx2').count(); if (done) break; const b = p.locator('#qa button').nth(k); if (!(await b.isDisabled())) await b.click(); }
    ok(/Верно/.test(await p.textContent('#status')), 'курс: «мат, пат или игра» — верный ответ принят');

    // звёзды ладьёй: кратчайший путь касаниями
    await p.goto(base + '/'); await p.click('#cat'); await p.waitForSelector('.tcard');
    await p.click('.tcard[data-t="st-r"]'); await p.waitForSelector('.tcell'); await p.click('.tcell[data-i="3"]');
    const route = await p.evaluate(() => {
      const it = window.__vs.sp.item; const steps = window.__vs.pieceSteps;
      const perm = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perm(a.slice(0, i).concat(a.slice(i + 1))).map(r => [x].concat(r)));
      const bfs = (a, b) => { const q = [[a, []]]; const seen = new Set([a]); while (q.length) { const [s, pth] = q.shift(); if (s === b) return pth; for (const x of steps(it.p, s)) if (!seen.has(x)) { seen.add(x); q.push([x, pth.concat(x)]); } } };
      let best = null;
      for (const o of perm(it.stars)) { let cur = it.start, pth = []; for (const s of o) { if (pth.includes(s)) continue; pth = pth.concat(bfs(cur, s)); cur = s; } if (!best || pth.length < best.length) best = pth; }
      return best;
    });
    await p.click(`#sb [data-sq="${route[0] === 'a1' ? 'b2' : 'a1'}"]`).catch(() => {});
    for (const s of route) await p.click(`#sb [data-sq="${s}"]`);
    ok(/Все звёзды собраны/.test(await p.textContent('#status')), 'звёзды: собраны за минимум ходов (' + route.length + ')');
    // те же звёзды вслепую: ввод полей текстом
    await p.click('#nx2'); await p.click('#svs [data-v="blind"]');
    ok(await p.locator('#sb').count() === 0, 'звёзды вслепую: доски нет');
    const it5 = await p.evaluate(() => window.__vs.sp.item);
    const first = await p.evaluate(() => { const it = window.__vs.sp.item; return window.__vs.pieceSteps(it.p, it.start)[0]; });
    await p.fill('#sinp', 'дэ пять ' + first); await p.press('#sinp', 'Enter');
    ok(/на /.test(await p.textContent('#status')) || await p.evaluate(() => window.__vs.sp.done()), 'звёзды вслепую: ход вводом поля (' + it5.start + '→' + first + ')');

    // тактика: решение касаниями, рейтинг растёт
    await p.click('#back'); await p.click('#back'); await p.click('.tab[data-s="tactics"]'); await p.waitForSelector('.tcard[data-t="fork"]');
    await p.evaluate(() => { window.__vs.state().settings.pzView = 'full'; });
    await p.click('.tcard[data-t="fork"]'); await p.waitForSelector('.tcell'); await p.click('#go');
    const r0 = await p.evaluate(() => window.__vs.state().prating);
    const mv = await p.evaluate(() => window.__vs.pp.item.moves);
    for (let k = 1; k < mv.length; k += 2) {
      await p.waitForFunction(() => !window.__vs.pp.busy());
      await p.click(`#pzb [data-sq="${mv[k].slice(0, 2)}"]`); await p.click(`#pzb [data-sq="${mv[k].slice(2, 4)}"]`);
    }
    await p.waitForFunction(() => window.__vs.pp.done());
    const r1 = await p.evaluate(() => window.__vs.state().prating);
    ok(/Решено с первого раза/.test(await p.textContent('#status')) && r1 > r0, `задача решена касаниями, рейтинг ${r0} → ${r1}`);

    // слепой вид: список фигур, неверный ход, подсказка, ввод текстом
    await p.click('#nx2'); await p.click('#pvs [data-v="list"]');
    await p.waitForFunction(() => !window.__vs.pp.busy());
    ok(await p.locator('#pzb').count() === 0 && /Белые/.test(await p.textContent('.plist')), 'вид «Список фигур»: доски нет, фигуры списком');
    const m2 = await p.evaluate(() => window.__vs.pp.item.moves);
    const wrong = await p.evaluate(() => { const it = window.__vs.pp.item; const g = new Chess(it.fen + ' 0 1'); g.move({ from: it.moves[0].slice(0, 2), to: it.moves[0].slice(2, 4), promotion: it.moves[0][4] }); const w = g.moves({ verbose: true }).find(m => m.from + m.to !== it.moves[1].slice(0, 4)); return w ? w.from + w.to : null; });
    if (wrong) { await p.fill('#inp', wrong); await p.click('#send'); ok(/не лучший/.test(await p.textContent('#status')), 'неверный ход отклонён: ' + wrong); }
    await p.click('#hint'); ok(/Подсказка/.test(await p.textContent('#status')), 'подсказка называет фигуру');
    for (let k = 1; k < m2.length; k += 2) { await p.waitForFunction(() => !window.__vs.pp.busy()); await p.fill('#inp', m2[k].slice(0, 4)); await p.click('#send'); }
    await p.waitForFunction(() => window.__vs.pp.done());
    ok(await p.evaluate(id => window.__vs.state().pz[id] === 2, await p.evaluate(() => window.__vs.pp.item.id)), 'с ошибкой и подсказкой — статус «С ошибкой»');

    // не решил → работа над ошибками
    await p.click('#nx2'); await p.waitForFunction(() => !window.__vs.pp.busy()); await p.click('#sol');
    const rv = await p.evaluate(() => window.__vs.state().review.length);
    ok(rv >= 2, 'нерешённые задачи попали в работу над ошибками: ' + rv);
    const due = await p.evaluate(() => window.__vs.state().review.every(r => r.due > new Date().toISOString().slice(0, 10)));
    ok(due, 'повтор назначен не раньше завтрашнего дня');

    // «Шах»: любой ход с шахом
    await p.goto(base + '/'); await p.click('#cat'); await p.waitForSelector('.tcard[data-t="check"]'); await p.click('.tcard[data-t="check"]'); await p.click('#go');
    const chk = await p.evaluate(() => { const it = window.__vs.pp.item; const g = new Chess(it.fen + ' 0 1'); const c = g.moves({ verbose: true }).filter(m => { g.move(m); const x = g.in_check(); g.undo(); return x; }); return c[c.length - 1].from + c[c.length - 1].to; });
    await p.fill('#inp', chk); await p.click('#send');
    ok(/Решено/.test(await p.textContent('#status')), '«Шах»: засчитан любой ход с шахом');

    // штурм: 3 задачи подряд + ошибка
    await p.goto(base + '/'); await p.click('#storm'); await p.click('#sgo'); await p.waitForSelector('#stb');
    for (let i = 0; i < 3; i++) {
      const s = await p.evaluate(() => ({ m: window.__vs.storm.item.moves, i: window.__vs.storm.idx(), id: window.__vs.storm.item.id }));
      for (let k = s.i; k < s.m.length; k += 2) { await p.click(`#stb [data-sq="${s.m[k].slice(0, 2)}"]`); await p.click(`#stb [data-sq="${s.m[k].slice(2, 4)}"]`); await p.waitForTimeout(350); }
      await p.waitForFunction(id => window.__vs.storm.item.id !== id, s.id);
    }
    ok(+(await p.textContent('#ssc')) === 3, 'штурм: 3 задачи решены');
    await p.click('#skp'); ok(/1\/5/.test(await p.textContent('#sev')), 'штурм: пропуск = ошибка');
    await p.click('#back'); ok(/Штурм окончен/.test(await p.textContent('h2')), 'штурм: итог и рекорд');
    ok(await p.evaluate(() => window.__vs.state().storm.b3 === 3), 'рекорд штурма сохранён');

    // старое сохранение и мусор в новых полях не ломают приложение
    const san = await p.evaluate(() => { const s = window.__vs.sanitizeState({ prating: 99999, pz: { 'ok1': 1, 'bad key!': 1, x: 7 }, review: [{ id: 'a', s: 'tactics', tp: 'fork', due: '2026-01-01', step: 0 }, { id: '<b>', s: 'x', tp: 'y', due: 'z', step: 9 }], settings: { pzView: 'evil', stormMin: 7 } }); return [s.prating, Object.keys(s.pz).join(), s.review.length, s.settings.pzView, s.settings.stormMin]; });
    ok(JSON.stringify(san) === JSON.stringify([800, 'ok1', 1, 'full', 3]), 'sanitizeState чистит новые поля ' + JSON.stringify(san));

    // слепые задачи (ступень 8) ведут в каталог в виде «Список фигур»
    await p.goto(base + '/'); await p.click('.step[data-run="puzzle"]'); await p.click('#pk [data-k="3"]'); await p.waitForSelector('.tcard');
    ok(await p.evaluate(() => window.__vs.state().settings.pzView) === 'list' && /Тактика/.test(await p.textContent('.tab.on')), 'ступень «Слепые задачи» → «По темам» в слепом виде');

    // обучение: 7 курсов, в каждом уроке есть задания, ответы проверяются правилами
    const crs = await p.evaluate(async () => {
      const vs = window.__vs; const all = await vs.loadAll(); const out = []; let n = 0;
      for (const c of vs.COURSES) { if (!c.lessons) continue;
        for (const l of c.lessons) { const items = vs.lessonItems(c, l, all); if (items.length < 2) out.push('мало заданий ' + c.id + ':' + l.id); n += items.length;
          for (const it of items) { const g = new Chess(it.fen + ' 0 1');
            if (it.gen === 'quiz' && it.sanOpts) { if (!it.opts.every(([m]) => g.move(m) && g.undo())) out.push('ход вне правил ' + it.id); if (!it.opts.some(([m]) => m === it.answer)) out.push('нет ответа ' + it.id); }
            else if (it.gen === 'quiz' && it.hl && /^k-sq/.test(it.id)) { /* правило квадрата: проверяем перебором ниже */ }
            else if (it.gen === 'mateplay') { if (g.in_check() || g.game_over()) out.push('мат-позиция ' + it.id); }
            else if (it.moves) { const u = it.moves[0]; const r = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!r) out.push('ход ' + it.id);
              else if (it.goal === 'nomate' && hasMateIn1(g)) out.push('мат не отбит ' + it.id); }
          } } }
      // правило квадрата: король догоняет пешку ⇔ ответ «да» (проверка честной гонкой: пешка бежит прямо, король — кратчайшим путём)
      for (let i = 1; i <= 8; i++) { const it = vs.genSquare(i); if (!it) { out.push('квадрат ' + i); continue; }
        const g = new Chess(it.fen + ' 0 1'); const pawn = it.hl; let pf = pawn.charCodeAt(0) - 97, pr = +pawn[1]; let k = g.board(); let bk = null;
        for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const x = k[r][f]; if (x && x.type === 'k' && x.color === 'b') bk = [f, 7 - r]; }
        let kf = bk[0], kr = bk[1] + 1; let caught = false;
        for (let step = 0; step < 12 && !caught; step++) { // ход чёрных, потом белых
          kf += Math.sign(pf - kf); kr += Math.sign(8 - kr); if (Math.max(Math.abs(kf - pf), Math.abs(kr - pr)) <= 1 && kr >= pr) { caught = true; break; }
          pr += (pr === 2 ? 2 : 1); if (pr >= 8) break; if (kf === pf && kr === pr) { caught = true; break; } }
        if (caught !== (it.answer === 'yes')) out.push('квадрат ответ ' + it.id); }
      return [n, out];
    });
    ok(crs[0] > 120 && !crs[1].length, `обучение: ${crs[0]} заданий в курсах, все проверены ${crs[1].slice(0, 5).join(',')}`);
    await p.goto(base + '/'); await p.click('#learn'); await p.waitForSelector('#crs .step');
    ok(await p.locator('#crs .step').count() === 7, 'обучение: 7 курсов на 4 уровнях');
    await p.click('#crs .step[data-c="mates"]'); await p.click('#cl .step[data-l="0"]'); await p.waitForSelector('#lgo'); await p.click('#lgo');
    await p.waitForSelector('#mpv');
    ok(/двумя ладьями/.test(await p.textContent('.coach')), 'мат двумя ладьями: задание против движка открылось');
    // играем вслепую случайным легальным ходом: соперник отвечает, счётчик ходов растёт
    const mpMove = await p.evaluate(() => { const g = window.__vs.mp.g(); const m = g.moves({ verbose: true }).find(x => !x.captured); return m.san; });
    await p.fill('#inp', mpMove); await p.click('#send'); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => window.__vs.mp.made() === 1 && window.__vs.mp.g().history().length >= 2), 'мат против движка: ход сделан, соперник ответил');
    await p.goto(base + '/'); await p.click('#learn'); await p.waitForSelector('#crs .step'); await p.click('#crs .step[data-c="blind"]');
    ok(await p.locator('[data-run]').count() === 9 && await p.locator('.medal').count() === 9, 'слепая игра шаг за шагом: 9 ступеней с медалями');

    // доска анализа: ходы, назад/вперёд, оценка Stockfish, FEN
    await p.goto(base + '/'); await p.click('#anl'); await p.waitForSelector('#ab');
    await p.click('#ab [data-sq="e2"]'); await p.click('#ab [data-sq="e4"]');
    await p.fill('#inp', 'e5'); await p.click('#send');
    ok(await p.locator('#aml .mvb').count() === 2, 'анализ: ходы касанием и текстом');
    await p.click('#ap'); ok(await p.locator('#aml .mvb.on').count() === 1 && /e4/.test(await p.textContent('#aml .mvb.on')), 'анализ: ход назад');
    await p.waitForFunction(() => /[+-]?\d+\.\d/.test(document.querySelector('#aeval').textContent), null, { timeout: 15000 }).catch(() => {});
    ok(/\d+\.\d/.test(await p.textContent('#aeval')) && (await p.textContent('#apv')).trim().length > 2, 'анализ: оценка Stockfish и лучшее продолжение ' + await p.textContent('#aeval'));
    await p.fill('#afen', 'not a fen'); await p.click('#aload'); ok(/Это не FEN/.test(await p.textContent('#status')), 'анализ: неверный FEN отклонён');
    await p.fill('#afen', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'); await p.click('#aload');
    await p.waitForFunction(() => /мат/i.test(document.querySelector('#aeval').textContent), null, { timeout: 15000 }).catch(() => {});
    ok(/Белые ставят мат в 1/.test(await p.textContent('#aeval')), 'анализ: своя позиция по FEN, движок видит мат ' + await p.textContent('#aeval'));
    await p.click('#ablind'); ok(await p.locator('#ab').count() === 0 && await p.locator('#ashow').count() === 1, 'анализ: «решить вслепую» прячет доску');

    // Telegram Mini App: мост к клиенту, язык из Telegram, системная «Назад», ссылки из бота
    const tctx = await browser.newContext({ viewport: { width: 390, height: 760 }, locale: 'ru-RU' });
    await tctx.addInitScript(() => { window.__tgEv = []; window.TelegramWebviewProxy = { postEvent: (n, d) => window.__tgEv.push([n, d]) }; });
    const tp = await tctx.newPage();
    tp.on('pageerror', e => errs.push('TG ' + e));
    const user = encodeURIComponent('user=' + encodeURIComponent(JSON.stringify({ id: 1, language_code: 'uz' })));
    await tp.goto(base + '/#tgWebAppPlatform=android&tgWebAppData=' + user); await tp.waitForTimeout(300);
    const ev = await tp.evaluate(() => window.__tgEv.map(x => x[0]));
    ok(ev.includes('web_app_ready') && ev.includes('web_app_expand') && ev.includes('web_app_setup_swipe_behavior'), 'Mini App: ready, expand, свайпы выключены');
    ok(/Taxtasiz shaxmat/.test(await tp.innerText('header')), 'Mini App: язык из Telegram (uz)');
    await tp.click('#cat'); await tp.waitForSelector('.tcard');
    const back = await tp.evaluate(() => window.__tgEv.filter(x => x[0] === 'web_app_setup_back_button').pop()[1]);
    ok(/"is_visible":true/.test(back), 'Mini App: системная «Назад» видна во вложенном экране');
    await tp.evaluate(() => window.Telegram.WebView.receiveEvent('back_button_pressed'));
    ok(await tp.locator('.path').count() === 1, 'Mini App: «Назад» Telegram возвращает на главную');
    const pid = await tp.evaluate(async () => (await window.__vs.loadSection('tactics')).pin[3].id);
    await tp.goto(base + '/?open=pz.tactics.pin.' + pid + '&lang=ru#tgWebAppPlatform=ios'); await tp.waitForTimeout(600);
    ok(await tp.evaluate(id => window.__vs.pp && window.__vs.pp.item.id === id, pid), 'ссылка из бота открывает нужную задачу');
    ok(!/open=/.test(await tp.evaluate(() => location.search)), 'после открытия ссылка очищается');
    await tp.goto(base + '/?open=storm'); await tp.waitForTimeout(300);
    ok(await tp.locator('#sgo').count() === 1, 'ссылка ?open=storm открывает штурм');
    await tp.goto(base + '/?open=pz.evil.<x>.1'); await tp.waitForTimeout(300);
    ok(await tp.locator('.path').count() === 1, 'кривая ссылка → главная');
    await tctx.close();

    // английский интерфейс
    await p.goto(base + '/'); await p.selectOption('#lang', 'en'); await p.click('#cat'); await p.waitForSelector('.tcard');
    const en = await p.innerText('#app');
    const ru = (en.replace(/Русский|Oʻzbekcha/g, '').match(/[А-Яа-яЁё]{4,}/g) || []);
    ok(/Chess from zero/.test(en) && !ru.length, 'каталог по-английски без русских слов ' + ru.slice(0, 5).join(','));
    ok(errs.length === 0, 'ошибок в консоли нет ' + errs.join(' | '));
    await ctx.close();
  } catch (e) {
    failed++; console.log('  FAIL ' + (e && e.stack || e));
  } finally {
    await browser.close(); srv.kill('SIGTERM');
  }
  console.log(failed ? `КАТАЛОГ: ${failed} провал(ов)` : 'КАТАЛОГ: всё зелёное');
  process.exit(failed ? 1 : 0);
})();
