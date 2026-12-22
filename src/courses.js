/* ============================== обучение: курсы по уровням ==============================
   Шесть курсов от первого знакомства с доской до игры вслепую — как раздел «Курсы» у школ на сайтах задач,
   но со своими текстами, со своими генераторами заданий и с задачами открытой базы Lichess (CC0).
   Уровни: Новичок (Правила) → Начинающий (Базовые маты, Как начинать партию, Считай размены)
   → Любитель (Тактика, Основы эндшпиля) → Разрядник (Слепая игра шаг за шагом).
   Задания курсов не меняют рейтинг в задачах (gen:'drill'), но засчитываются в прогресс урока. */

const PVAL={p:1,n:3,b:3,r:5,q:9,k:100};

/* размен на поле sq: сторона, которая ходит, бьёт наименее ценной фигурой; итог — её выигрыш (null — бить нечем) */
function seeCap(g,sq,depth=0){
  if(depth>12) return 0;
  const caps=g.moves({verbose:true}).filter(m=>m.to===sq&&m.captured);
  if(!caps.length) return null;
  caps.sort((a,b)=>PVAL[a.piece]-PVAL[b.piece]);
  const m=caps[0]; g.move(m); const reply=seeCap(g,sq,depth+1); g.undo();
  return PVAL[m.captured]-Math.max(0,reply===null?0:reply);
}
/* после хода стороны соперник ничего не выигрывает взятием */
function noLosingCaptures(g){
  const seen=new Set();
  for(const m of g.moves({verbose:true})){ if(!m.captured||seen.has(m.to)) continue; seen.add(m.to); const v=seeCap(g,m.to); if(v!==null&&v>0) return false; }
  return true;
}
/* фигура спасена: ни одного выгодного взятия у соперника. Если ход — шах, смотрим дальше:
   на любой уход от шаха у нас есть ход, после которого снова нечего выгодно взять */
function savedAfter(g){
  if(g.in_stalemate()) return false;
  if(!g.in_check()) return noLosingCaptures(g);
  for(const rp of g.moves({verbose:true})){
    g.move(rp); let ok=false;
    for(const m of g.moves({verbose:true})){ g.move(m); ok=!g.in_check()&&!g.in_stalemate()&&noLosingCaptures(g); g.undo(); if(ok) break; }
    g.undo(); if(!ok) return false;
  }
  return true;
}
function hasMateIn1(g){ for(const m of g.moves({verbose:true})){ g.move(m); const x=g.in_checkmate(); g.undo(); if(x) return true; } return false; }
function fenAfter(line){ const g=new Chess(); for(const s of line.split(' ').filter(Boolean)) if(!g.move(s)) return null; return g.fen().split(' ').slice(0,4).join(' '); }

/* ---------- «Считай нападения и защиты»: выгодно ли взять? ---------- */
function attackersOn(fen,sq,color){
  // сколько фигур цвета color могут взять на sq (ставим на sq чужую пешку или коня и считаем взятия)
  const g=new Chess(fen+' 0 1'); const was=g.get(sq); g.remove(sq);
  const other=color==='w'?'b':'w';
  if(!g.put({type:(sq[1]==='1'||sq[1]==='8')?'n':'p',color:other},sq)) return 0;
  const f=g.fen().split(' '); f[1]=color; f[3]='-';
  let n=0; try{ const h=new Chess(f.join(' ')); n=new Set(h.moves({verbose:true}).filter(m=>m.to===sq).map(m=>m.from)).size; }catch(e){ n=0; }
  void was; return n;
}
function genSee(i){
  const r=seeded('see-'+i); const want=i%2===1;   // нечётные — «да, выгодно», чётные — «нет»
  for(let t=0;t<3000;t++){
    const used=new Set();
    const tgt=freeSq(r,used,s=>s[1]>'2'&&s[1]<'7'&&s[0]>'a'&&s[0]<'h'); if(!tgt) continue;
    const tp=sPick(r,['p','n','b','r']);
    const list=[[tgt,tp,'b']];
    const nA=1+Math.floor(r()*3), nD=Math.floor(r()*3);
    const near=s=>kdist(s,tgt)<=3;
    for(let k=0;k<nA;k++){ const s=freeSq(r,used,near); if(s) list.push([s,sPick(r,['p','n','b','r','q']),'w']); }
    for(let k=0;k<nD;k++){ const s=freeSq(r,used,near); if(s) list.push([s,sPick(r,['p','n','b','r']),'b']); }
    const wk=freeSq(r,used,s=>!near(s)), bk=freeSq(r,used,s=>!near(s)&&kdist(s,wk)>1);
    if(!wk||!bk) continue;
    list.push([wk,'k','w'],[bk,'k','b']);
    const fen=mkPos(list,'w'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(g.in_check()) continue;
    const v=seeCap(g,tgt); if(v===null||v===0) continue;
    if((v>0)!==want) continue;
    const a=attackersOn(fen,tgt,'w'), d=attackersOn(fen,tgt,'b');
    if(a<1) continue;
    return {id:'g-see-'+i, gen:'quiz', fen, side:'w', q:'Выгодно ли белым взять фигуру на {s}?', qv:{s:tgt}, hl:tgt,
      opts:[['yes','Да, выгодно'],['no','Нет, невыгодно']], answer:want?'yes':'no',
      why:want?'Нападают {a}, защищают {d}. После всех разменов на {s} белые остаются с лишним материалом.':'Нападают {a}, защищают {d}. Размен на {s} белым невыгоден: отдадут больше, чем заберут.',
      whyv:{a,d,s:tgt}, rating:450+i*20};
  }
  return null;
}
/* ---------- «Не оставляй фигуру под боем»: спаси фигуру ---------- */
function genSave(i){
  const r=seeded('save-'+i);
  for(let t=0;t<3000;t++){
    const used=new Set();
    const x=freeSq(r,used,s=>s[1]>'2'&&s[1]<'7'); const xt=sPick(r,['n','b','r','q']);
    const list=[[x,xt,'w']];
    const at=sPick(r,['p','n','b','r']);
    // нападающий: ставим так, чтобы он бил x
    let as=null;
    for(let k=0;k<40&&!as;k++){ const s=freeSq(r,used,q=>kdist(q,x)<=3); if(!s) break;
      if(at==='p'&&!(Math.abs(fOf(s)-fOf(x))===1&&rOf(s)-rOf(x)===1)){ used.delete(s); continue; }
      as=s; }
    if(!as) continue;
    list.push([as,at,'b']);
    for(let k=0,n=Math.floor(r()*3);k<n;k++){ const s=freeSq(r,used); if(s) list.push([s,sPick(r,['p','n','b']),r()<.5?'w':'b']); }
    const wk=freeSq(r,used,s=>kdist(s,x)>1), bk=freeSq(r,used,s=>kdist(s,wk)>1);
    if(!wk||!bk) continue;
    list.push([wk,'k','w'],[bk,'k','b']);
    const fen=mkPos(list,'w'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(g.in_check()||g.game_over()) continue;
    // сейчас фигура под боем: если бы ходили чёрные, они бы выиграли материал на x
    const gb=new Chess(fen.replace(' w ',' b ')+' 0 1'); const v=seeCap(gb,x); if(v===null||v<=0) continue;
    const saves=g.moves({verbose:true}).filter(m=>{ g.move(m); const ok=savedAfter(g); g.undo(); return ok; });
    if(!saves.length||saves.length>g.moves().length*0.6) continue;
    return {id:'g-sv-'+i, gen:'drill', goal:'save', fen, moves:[saves[0].from+saves[0].to+(saves[0].promotion||'')], rating:350+i*20, pre:false};
  }
  return null;
}
/* ---------- мат тяжёлыми фигурами: играешь против защищающегося движка ---------- */
const MATE_SETUPS={krr:{p:['r','r'],limit:8,name:'двумя ладьями'}, kq:{p:['q'],limit:12,name:'ферзём'}, kr:{p:['r'],limit:20,name:'ладьёй'}, kqr:{p:['q','r'],limit:6,name:'ферзём и ладьёй'}};
function genMatePlay(setup,i){
  const S0=MATE_SETUPS[setup]; const r=seeded('mp-'+setup+'-'+i);
  for(let t=0;t<2000;t++){
    const used=new Set();
    const bk=freeSq(r,used,s=>fOf(s)>=2&&fOf(s)<=5&&rOf(s)>=2&&rOf(s)<=5);   // король соперника в центре — гнать к краю
    const wk=freeSq(r,used,s=>kdist(s,bk)>=2&&kdist(s,bk)<=4);
    if(!bk||!wk) continue;
    const list=[[bk,'k','b'],[wk,'k','w']];
    for(const p of S0.p){ const s=freeSq(r,used,q=>kdist(q,bk)>=2); if(s) list.push([s,p,'w']); }
    if(list.length<2+S0.p.length) continue;
    const fen=mkPos(list,'w'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(g.in_check()||g.game_over()) continue;
    if(hasMateIn1(g)) continue;
    return {id:'k-mp-'+setup+'-'+i, gen:'mateplay', setup, fen, limit:S0.limit, rating:500+i*30};
  }
  return null;
}

/* ---------- «Как начинать партию»: позиции из реальных начал (строятся ходами — всегда законны) ---------- */
const OPENING_Q=[
  {line:'', q:'Какой первый ход сильнее борется за центр?', opts:['e4','h4','a4'], answer:'e4', why:'Пешка e4 занимает центр и открывает дорогу ферзю и слону. Крайние пешки в начале почти ничего не делают.'},
  {line:'e4 e5', q:'Какой ход развивает фигуру и сразу нападает на пешку e5?', opts:['Nf3','Nh3','Qh5'], answer:'Nf3', why:'Конь идёт к центру и нападает на e5. Конь на краю доски слабее, а ферзь рано выходить не должен.'},
  {line:'d4 d5', q:'Какой ход по правилам дебюта лучше?', opts:['c4','h3','a4'], answer:'c4', why:'c4 атакует центральную пешку d5. Ходы крайними пешками не развивают фигуры и не борются за центр.'},
  {line:'e4 e5 Nf3 Nc6', q:'Какой ход выводит новую фигуру?', opts:['Bc4','h4','Rg1'], answer:'Bc4', why:'Слон выходит на активную диагональ и смотрит на слабое поле f7. Ладья и крайняя пешка фигуры не развивают.'},
  {line:'e4 e5 Nf3 Nc6 Bc4 Bc5', q:'Король ещё в центре. Какой ход лучше?', opts:['O-O','Kf1','Ke2'], answer:'O-O', why:'Рокировка уводит короля в безопасность и вводит в игру ладью. Ход королём без рокировки лишает права рокироваться.'},
  {line:'e4 e5 Qh5', q:'Ферзь белых вышел рано. Какой ход развивает фигуру и защищает пешку e5?', opts:['Nc6','Ke7','g5'], answer:'Nc6', why:'Конь защищает e5 и развивается. Ранний ферзь — мишень: его можно гнать с темпом.'},
  {line:'d4 Nf6 c4 e6 Nc3', q:'Какой ход чёрных развивает слона и связывает коня c3?', opts:['Bb4','a6','h6'], answer:'Bb4', why:'Слон выходит с темпом и связывает коня, который защищает центр. Это идея защиты Нимцовича.'},
  {line:'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6', q:'Конь f6 напал на пешку e4. Какой ход белых лучше?', opts:['Nc3','e5','Bd3'], answer:'Nc3', why:'Конь защищает e4 и развивается. Ход e5 преждевременен, а слон на d3 закрывает ферзя.'},
];
const FOOLS=[
  {line:'e4 e5 Bc4 Nc6 Qh5', fix:'g7g6'},
  {line:'e4 e5 Qf3 Nc6 Bc4', fix:'d8f6'},
  {line:'e4 e5 Bc4 Bc5 Qh5', fix:'d8e7'},
  {line:'e4 Nc6 Bc4 Nd4 Qh5', fix:'e7e6'},
];

/* ---------- «Правило квадрата»: догонит ли король пешку? ---------- */
function genSquare(i){
  const r=seeded('sq-'+i); const want=i%2===1;
  for(let t=0;t<3000;t++){
    const pf=Math.floor(r()*8), pr=1+Math.floor(r()*4);   // горизонтали 2–5
    const pawn=FILES[pf]+(pr+1);
    const kf=Math.floor(r()*8), kr=2+Math.floor(r()*6); const bk=FILES[kf]+(kr+1);
    if(kdist(bk,pawn)<2) continue;
    if(kf===pf&&kr>pr) continue;   // король уже стоит впереди на пути — слишком просто
    const wk=pf<4?'h1':'a1'; if(kdist(wk,bk)<2||kdist(wk,pawn)<2) continue;
    const steps=7-pr-(pr===1?1:0);   // ходов пешки до превращения (с начального поля — прыжок через поле)
    const kmoves=Math.max(Math.abs(kf-pf),7-kr);
    const catches=kmoves<=steps+1;   // ходят чёрные: король «входит в квадрат» — к превращению он рядом и забирает нового ферзя
    if(catches!==want) continue;
    const fen=mkPos([[pawn,'p','w'],[bk,'k','b'],[wk,'k','w']],'b'); if(!fen) continue;
    return {id:'k-sq-'+i, gen:'quiz', fen, side:'b', hl:pawn, q:'Ходят чёрные. Успеет ли король догнать пешку {s}?', qv:{s:pawn},
      opts:[['yes','Да, догонит'],['no','Нет, пешка пройдёт']], answer:want?'yes':'no',
      why:want?'Король внутри квадрата пешки — он успевает к полю превращения.':'Король вне квадрата пешки: ему нужно {k} ходов, а пешке — {p}.', whyv:{k:kmoves,p:steps}, rating:500+i*20};
  }
  return null;
}

/* ---------- источники заданий урока ---------- */
const kcache=new Map();
function easiest(topics,tid,n,skip){
  const list=((topics&&topics[tid])||[]).slice().sort((a,b)=>a.rating-b.rating);
  return list.slice(skip||0,(skip||0)+n);
}
function lessonItems(course,lesson,all){
  const key=course.id+':'+lesson.id; if(kcache.has(key)) return kcache.get(key);
  const src=lesson.src||{}; let items=[];
  const n=(k,f)=>{ const out=[]; for(let i=1;i<=k;i++){ const x=f(i); if(x) out.push(x); } return out; };
  if(src.pz){ const [sec,tid]=src.pz; items=easiest(all[sec],tid,src.n||6,src.skip).map(x=>Object.assign({},x,{id:'k-'+course.id.slice(0,2)+'-'+x.id, gen:'drill', pre:true})); }
  else if(src.mate) items=n(src.n||3,i=>genMatePlay(src.mate,i));
  else if(src.gen==='see') items=n(src.n||6,i=>{ const x=genSee(i+(src.skip||0)); return x&&Object.assign({},x,{id:'k-'+x.id}); });
  else if(src.gen==='save') items=n(src.n||5,i=>{ const x=genSave(i+(src.skip||0)); return x&&Object.assign({},x,{id:'k-'+x.id}); });
  else if(src.gen==='square') items=n(src.n||6,genSquare);
  else if(src.gen==='castle') items=n(src.n||3,i=>{ const x=genCastle(i+10); return x&&Object.assign({},x,{id:'k-op-cs-'+i}); });
  else if(src.gen==='openq') items=OPENING_Q.map((o,k)=>{ const fen=fenAfter(o.line); if(!fen) return null; const g=new Chess(fen+' 0 1');
      const opts=o.opts.map(s=>{ const m=g.move(s); if(!m) return null; g.undo(); return [m.san,m.san]; }); if(opts.some(x=>!x)) return null;
      return {id:'k-op-q-'+(k+1), gen:'quiz', fen, side:fen.split(' ')[1], q:o.q, opts, sanOpts:true, answer:new Chess(fen+' 0 1').move(o.answer).san, why:o.why, rating:300+k*40}; }).filter(Boolean);
  else if(src.gen==='fools') items=FOOLS.map((o,k)=>{ const fen=fenAfter(o.line); return fen&&{id:'k-op-f-'+(k+1), gen:'drill', goal:'nomate', fen, moves:[o.fix], rating:350, pre:false}; }).filter(Boolean);
  kcache.set(key,items); return items;
}

const COURSES=[
  {id:'rules', lvl:0, title:'Правила шахмат', desc:'Как ходят фигуры, шах, мат, рокировка. 16 уроков для того, кто впервые видит доску.'},
  {id:'mates', lvl:1, title:'Базовые маты', desc:'Мат ферзём, ладьёй и двумя ладьями против короля — играешь сам против защищающегося движка.', lessons:[
    {id:'ladder', title:'Мат двумя ладьями', text:'Ладьи по очереди отрезают королю горизонталь за горизонталью — «лесенкой» — и прижимают его к краю. Держи ладьи подальше от короля соперника, чтобы он не мог на них напасть.', src:{mate:'krr',n:3}},
    {id:'qr', title:'Ферзь и ладья', text:'Та же лесенка, только быстрее: ферзь и ладья по очереди отрезают ряды. Следи, чтобы ни одна фигура не стояла рядом с королём без защиты.', src:{mate:'kqr',n:3}},
    {id:'queen', title:'Мат ферзём', text:'Ферзь ходом «как конь» от короля соперника сужает ему «коробку». Когда король прижат к краю, подводи своего короля и ставь мат. Осторожно с патом: оставляй королю хотя бы одно поле, пока не готов матовать.', src:{mate:'kq',n:3}},
    {id:'rook', title:'Мат ладьёй', text:'Ладья одна не матует — нужен свой король. Ставь короля напротив короля соперника (оппозиция) и давай шах ладьёй по краю. Ладьёй отрезай короля, а королём подходи ближе.', src:{mate:'kr',n:3}},
    {id:'backrank', title:'Мат на последней горизонтали', text:'Король спрятался за своими пешками, и выхода у него нет. Ладья или ферзь на последней горизонтали ставят мат.', src:{pz:['mate','backrank'],n:6}},
  ]},
  {id:'opening', lvl:1, title:'Как начинать партию', desc:'Центр, развитие, рокировка и защита от детского мата — правила, которые выигрывают партии у новичков.', lessons:[
    {id:'principles', title:'Центр и развитие', text:'Три правила начала партии: займи центр пешкой, выведи коней и слонов к центру, спрячь короля рокировкой. Не ходи одной фигурой дважды и не выводи ферзя рано.', src:{gen:'openq'}},
    {id:'fools', title:'Защита от детского мата', text:'Ферзь и слон вместе бьют по слабому полю f7 (у белых — f2). Увидел угрозу «ферзь бьёт f7 с матом» — закрой поле или защити его.', src:{gen:'fools'}},
    {id:'castle', title:'Рокируй вовремя', text:'Рокировка — единственный ход сразу двумя фигурами: король уходит в укрытие, ладья выходит в игру. Сделай её в первые 10 ходов.', src:{gen:'castle',n:3}},
    {id:'traps', title:'Ловушки в дебюте', text:'В начале партии фигуры ещё не защищают друг друга, и тактика решает быстро. Найди, как наказать ошибку соперника.', src:{pz:['openings','italian'],n:6}},
  ]},
  {id:'material', lvl:1, title:'Считай размены', desc:'Можно ли брать? Сколько нападает и сколько защищает? Как не оставить фигуру под боем.', lessons:[
    {id:'values', title:'Ценность фигур', text:'Пешка — 1, конь и слон — по 3, ладья — 5, ферзь — 9. Король бесценен. Отдавать фигуру дороже за фигуру дешевле — плохой обмен.', src:{pz:['basics','hanging'],n:6}},
    {id:'count', title:'Нападения и защиты', text:'Перед взятием посчитай, сколько твоих фигур бьют поле и сколько фигур соперника его защищают. Бей, если нападающих больше или если берёшь дешёвой фигурой дорогую.', src:{gen:'see',n:8}},
    {id:'save', title:'Не оставляй фигуру под боем', text:'Фигура под ударом — спаси её: уведи на безопасное поле, защити или закройся. Каждый ход проверяй: что может взять соперник?', src:{gen:'save',n:6}},
  ]},
  {id:'tactics', lvl:2, title:'Тактика с нуля', desc:'Вилка, связка, сквозной удар, вскрытое нападение и другие приёмы — с объяснением и простыми задачами.', lessons:[
    {id:'fork', title:'Вилка', text:'Одна фигура нападает сразу на две. Соперник спасёт одну — вторую ты заберёшь. Чаще всего вилки ставят конь, пешка и ферзь.', src:{pz:['tactics','fork'],n:6}},
    {id:'pin', title:'Связка', text:'Фигура не может уйти, потому что за ней стоит более ценная фигура или король. Связанную фигуру можно атаковать ещё раз.', src:{pz:['tactics','pin'],n:6}},
    {id:'skewer', title:'Сквозной удар', text:'Как связка наоборот: нападаешь на ценную фигуру, она уходит — и открывает ту, что стоит за ней.', src:{pz:['tactics','skewer'],n:6}},
    {id:'discovered', title:'Вскрытое нападение', text:'Одна фигура уходит и открывает линию другой. Если уходящая фигура тоже нападает — это двойной удар.', src:{pz:['tactics','discovered'],n:6}},
    {id:'deflection', title:'Отвлечение', text:'Защитник держит важное поле. Заставь его уйти — взятием, шахом или жертвой — и поле останется без защиты.', src:{pz:['tactics','deflection'],n:6}},
    {id:'capdef', title:'Уничтожение защиты', text:'Забери фигуру, которая защищает главную цель, — и цель падёт следующим ходом.', src:{pz:['tactics','capdef'],n:6}},
    {id:'trapped', title:'Ловля фигуры', text:'Фигуре соперника некуда уйти. Нападай на неё — и выигрывай материал.', src:{pz:['tactics','trapped'],n:6}},
  ]},
  {id:'endgame', lvl:2, title:'Основы эндшпиля', desc:'Правило квадрата, оппозиция, проходная пешка и ладейные окончания.', lessons:[
    {id:'square', title:'Правило квадрата', text:'Мысленно построй квадрат от пешки до последней горизонтали. Если король соперника может зайти в этот квадрат своим ходом — он догонит пешку. Если нет — пешка станет ферзём.', src:{gen:'square',n:8}},
    {id:'pawn', title:'Пешечный эндшпиль', text:'Короли встали друг напротив друга через одно поле — это оппозиция. Кто не должен ходить, тот её держит: король соперника вынужден уступить дорогу.', src:{pz:['endgame','pawn'],n:6}},
    {id:'promotion', title:'Проведи пешку в ферзи', text:'Проходную пешку надо двигать. Король идёт впереди неё, а лишние фигуры отрезают короля соперника.', src:{pz:['endgame','promotion'],n:6}},
    {id:'rook', title:'Ладейный эндшпиль', text:'Ладья любит открытые линии и стоит позади проходной пешки — своей или чужой. Активная ладья важнее лишней пешки.', src:{pz:['endgame','rook'],n:6}},
    {id:'krmate', title:'Мат ладьёй', text:'Главный навык эндшпиля: король и ладья против короля. Оппозиция королей и шах ладьёй по краю.', src:{mate:'kr',n:2}},
  ]},
  {id:'blind', lvl:3, title:'Слепая игра шаг за шагом', desc:'Девять упражнений пути, у каждого три планки: бронза, серебро, золото. Золото во всех — ты готов играть вслепую.'},
];
const COURSE_LEVELS=[{name:'Новичок'},{name:'Начинающий'},{name:'Любитель'},{name:'Разрядник'}];
const COURSE_ELO=['0–600','600–1000','1000–1400','1400+'];

/* ---------- «Слепая игра шаг за шагом»: планки по упражнениям пути ---------- */
const BLIND_GOALS=[
  {k:'coords', title:'Координаты', text:'Сколько полей найдёшь за минуту. Золото — когда находишь поле почти не думая.', need:[15,25,35], val:()=>S.best.coords||0},
  {k:'color', title:'Цвет поля', text:'Цвет любого поля без доски: a1 тёмное, h1 светлое, дальше — чередование.', need:[15,25,35], val:()=>S.best.color||0},
  {k:'diag', title:'Диагонали', text:'Видеть, лежат ли два поля на одной диагонали, — основа игры слонами и ферзём вслепую.', need:[8,14,20], val:()=>S.best.diag||0},
  {k:'knight', title:'Маршрут коня', text:'За сколько прыжков конь дойдёт до поля. Считай в уме, не рисуя доску.', need:[6,10,14], val:()=>S.best.knight||0},
  {k:'attack', title:'Бьёт ли фигура', text:'Линии ударов с преградами — так ты проверяешь каждый ход вслепую.', need:[8,14,20], val:()=>S.best.attack||0},
  {k:'memory', title:'Запомни позицию', text:'Уровень — сколько фигур держишь в памяти после одного взгляда.', need:[6,10,14], val:()=>S.levels.memory||0},
  {k:'mental', title:'Партия в уме', text:'Сколько полуходов дебюта ведёшь в голове и отвечаешь на вопросы по позиции.', need:[10,20,30], val:()=>S.levels.mental||0},
  {k:'puzzle', title:'Слепые задачи', text:'Сколько задач решено по списку фигур, без доски.', need:[5,20,50], val:()=>S.puzzles.solved||0},
  {k:'game', title:'Партия вслепую', text:'Победы над движком. Бронза — с пустой доской, серебро — только по записи, золото — полностью вслепую.', need:[1,1,1], val:()=>0},
];
function blindMedals(gl){
  if(gl.k==='game'){ const w=S.games.wonBy||{}; return [(w.empty||0)+(w.list||0)+(w.blind||0)>=1,(w.list||0)+(w.blind||0)>=1,(w.blind||0)>=1].filter(Boolean).length; }
  const v=gl.val(); return gl.need.filter(x=>v>=x).length;
}
/* id заданий урока без построения позиций (для процентов на экране курсов) */
function lessonIds(c,l,all){
  const src=l.src||{}; const k=src.n||0; const r=(n,f)=>Array.from({length:n},(_,i)=>f(i+1));
  if(src.pz) return lessonItems(c,l,all).map(x=>x.id);
  if(src.mate) return r(k||3,i=>'k-mp-'+src.mate+'-'+i);
  if(src.gen==='see') return r(k||6,i=>'k-g-see-'+(i+(src.skip||0)));
  if(src.gen==='save') return r(k||5,i=>'k-g-sv-'+(i+(src.skip||0)));
  if(src.gen==='square') return r(k||6,i=>'k-sq-'+i);
  if(src.gen==='castle') return r(k||3,i=>'k-op-cs-'+i);
  if(src.gen==='openq') return OPENING_Q.map((_,i)=>'k-op-q-'+(i+1));
  if(src.gen==='fools') return FOOLS.map((_,i)=>'k-op-f-'+(i+1));
  return [];
}
function courseDone(c,all){
  if(c.id==='rules') return COURSE.reduce((a,l)=>{ const it=courseItems(l.id,all.basics); return [a[0]+it.filter(x=>solvedSt(x.id)).length,a[1]+it.length]; },[0,0]);
  if(c.id==='blind') return [BLIND_GOALS.reduce((a,gl)=>a+blindMedals(gl),0),BLIND_GOALS.length*3];
  return c.lessons.reduce((a,l)=>{ const it=lessonIds(c,l,all); return [a[0]+it.filter(id=>solvedSt(id)).length,a[1]+it.length]; },[0,0]);
}
function loadAll(){ return Promise.all(CATALOG.map(s=>loadSection(s.id))).then(arr=>{ const o=Object.create(null); CATALOG.forEach((s,i)=>{ o[s.id]=arr[i]; }); return o; }); }

/* ============================== экраны ============================== */
/* курсы с объяснениями — блок на экране «Школа» (src/school.js) */
function coursesBlock(){
  const el=$('#crs'); if(!el) return;
  loadAll().then(all=>{
    if(!$('#crs')) return;
    let html=`<h3>${t('Курсы с объяснением')}</h3><p class="muted small">${t('Короткий урок своими словами и задания с проверкой — от базовых матов до слепой игры.')}</p>`;
    COURSE_LEVELS.forEach((lv,li)=>{
      const cs=COURSES.filter(c=>c.lvl===li&&c.id!=='rules'); if(!cs.length) return;
      html+=`<div class="muted small" style="margin:10px 0 6px">${t(lv.name)} · ${COURSE_ELO[li]}</div><div class="path">`+cs.map(c=>{ const [d,n]=courseDone(c,all); const pct=n?Math.round(d*100/n):0;
        return `<button class="step" data-c="${c.id}"><div class="num${n&&d===n?' done':''}">${pct}%</div><div class="body"><div class="t">${t(c.title)}</div><div class="d">${t(c.desc)}</div></div><span class="chev">${ico('chev')}</span></button>`; }).join('')+`</div>`;
    });
    $('#crs').innerHTML=html;
    $$('#crs .step').forEach(b=>{ b.onclick=()=>openCourse(b.dataset.c,all); });
  }).catch(()=>{ if($('#crs')) $('#crs').innerHTML=''; });
}
function coursesScreen(){ schoolScreen(); }
function openCourse(id,all){
  if(id==='rules'){ courseFromSchool=true; courseScreen(); return; }
  if(id==='blind'){ blindCourseScreen(); return; }
  const c=COURSES.find(x=>x.id===id); if(!c) return schoolScreen();
  screen(`<div class="col">${topBar(t(c.title))}<p class="muted">${t(c.desc)}</p><div id="cl"></div></div>`);
  bindBack(schoolScreen);
  const rows=c.lessons.map((l,i)=>{ const it=lessonIds(c,l,all); const d=it.filter(id=>solvedSt(id)).length;
    return `<button class="step" data-l="${i}"><div class="num${it.length&&d===it.length?' done':''}">${i+1}</div><div class="body"><div class="t">${t(l.title)}</div></div><div class="best">${d}/${it.length}</div><span class="chev">${ico('chev')}</span></button>`; }).join('');
  const next=Math.max(0,c.lessons.findIndex(l=>lessonIds(c,l,all).some(id=>!solvedSt(id))));
  $('#cl').innerHTML=`<button class="btn primary wide" id="cgo">${t('Продолжить: {l}',{l:t(c.lessons[next].title)})}</button><div class="path" style="margin-top:12px">${rows}</div>`;
  on('cgo','click',()=>courseLesson(c,next,all));
  $$('#cl .step').forEach(b=>{ b.onclick=()=>courseLesson(c,+b.dataset.l,all); });
}
function courseLesson(c,i,all){
  const l=c.lessons[i]; if(!l){ openCourse(c.id,all); return; }
  if(!kcache.has(c.id+':'+l.id)){   // задания строятся десятки миллисекунд — сначала показываем экран
    screen(`<div class="col">${topBar(t('Урок {n}',{n:i+1}))}<h2>${t(l.title)}</h2><div class="card empty">${t('Готовлю задания…')}</div></div>`);
    bindBack(()=>openCourse(c.id,all));
    setTimeout(()=>{ lessonItems(c,l,all); if(document.querySelector('.card.empty')) courseLesson(c,i,all); },30); return;
  }
  const items=lessonItems(c,l,all);
  const first=Math.max(0,items.findIndex(x=>!solvedSt(x.id)));
  screen(`<div class="col">${topBar(t('Урок {n}',{n:i+1}))}<h2>${t(l.title)}</h2><div class="card coach"><div>${t(l.text)}</div></div>
    ${items.length?`<div class="tgrid">${items.map((x,k)=>`<button class="tcell ${solvedSt(x.id)?'ok':pzStatus(x.id)===3?'bad':''}" data-i="${k}"><b>${k+1}</b><span>${solvedSt(x.id)?'✓':'—'}</span></button>`).join('')}</div>`:`<div class="card empty">${t('Задания не построились — открой урок ещё раз.')}</div>`}
    <div class="row" style="margin-top:14px"><button class="btn primary wide" id="lgo">${t('Начать')}</button>${i+1<c.lessons.length?`<button class="btn wide" id="lnx">${t('Следующий урок')}</button>`:''}</div></div>`);
  bindBack(()=>openCourse(c.id,all));
  const ctx={sec:'', tid:'', lesson:l, back:()=>courseLesson(c,i,all), done:()=>i+1<c.lessons.length?courseLesson(c,i+1,all):openCourse(c.id,all), allDone:()=>items.every(x=>solvedSt(x.id))};
  on('lgo','click',()=>{ if(items.length) playList(items,first,ctx); });
  on('lnx','click',()=>courseLesson(c,i+1,all));
  $$('.tcell').forEach(b=>{ b.onclick=()=>playList(items,+b.dataset.i,ctx); });
}
function blindCourseScreen(){
  const medal=n=>['○○○','●○○','●●○','●●●'][n];
  const rows=BLIND_GOALS.map((gl,i)=>{ const m=blindMedals(gl); const v=gl.val();
    const need=gl.k==='game'?'':` · ${t('сейчас {v}, планки {a} / {b} / {c}',{v,a:gl.need[0],b:gl.need[1],c:gl.need[2]})}`;
    return `<div class="card"><div class="row"><b>${i+1}. ${t(gl.title)}</b><div class="spacer"></div><span class="medal m${m}" aria-label="${t('медалей: {n} из 3',{n:m})}">${medal(m)}</span></div>
      <p class="muted small">${t(gl.text)}${need}</p><button class="btn sm wide" data-run="${gl.k}">${m===3?t('Повторить'):t('Тренироваться')}</button></div>`; }).join('');
  screen(`<div class="col">${topBar(t('Слепая игра шаг за шагом'))}<p class="muted">${t('Бронза — уверенно, серебро — быстро, золото — как у тех, кто играет вслепую. Иди по порядку: каждая ступень готовит следующую.')}</p>${rows}</div>`);
  bindBack(schoolScreen);
  $$('[data-run]').forEach(b=>{ b.onclick=()=>STEPS.find(s=>s.k===b.dataset.run).run(); });
}

/* ============================== мат против защищающегося движка ============================== */
const drawWhy=g=>g.in_stalemate()?t('Пат — ничья. Оставляй королю свободное поле, пока не готов матовать.'):g.in_threefold_repetition()?t('Позиция повторилась трижды — ничья. Не гоняй короля по кругу, прижимай к краю.'):t('Ничья — мата уже не поставить.');
function matePlayer(item,ctx,nav){
  const g=new Chess(item.fen+' 0 1'); const S0=MATE_SETUPS[item.setup];
  let view=S.settings.pzView, made=0, busy=false, done=false, peeks=0;
  window.__vs.mp={item, g:()=>g, made:()=>made, done:()=>done};
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="pill" id="mpinfo"></span></div>
    <div class="gwrap"><div class="gleft"><div id="mpv"></div></div><div class="gright">
    <div class="card coach"><div class="muted small">${t(ctx.lesson?ctx.lesson.title:'Мат')}</div><div>${t('Поставь мат {p} не больше чем за {n} ходов. Соперник защищается.',{p:t(S0.name),n:item.limit})}</div></div>
    ${viewSeg('mvs',view)}
    <div class="status" id="status" aria-live="polite"></div>
    <div id="mi">${moveInputHTML()}</div>
    <div class="iconbar tools"><button class="btn" id="rep" title="${t('Прочитать позицию')}" aria-label="${t('Прочитать позицию')}">${ico('ear')}</button><button class="btn" id="peek" title="${t('Подсмотреть (3 с)')}" aria-label="${t('Подсмотреть (3 с)')}">${ico('eye')}</button><button class="btn" id="rst" title="${t('Начать заново')}" aria-label="${t('Начать заново')}">${ico('reset')}</button></div>
    <div id="after"></div></div></div>`,'wide');
  const root=$('#mpv');   // этот экземпляр игрока жив, пока его доска на странице
  on('back','click',nav.back);
  const setStatus=x=>{ $('#status').textContent=x; };
  const info=()=>{ $('#mpinfo').textContent=t('ход {i} из {n}',{i:Math.min(made+1,item.limit),n:item.limit}); };
  function render(){
    const h=g.history({verbose:true}); const last=h[h.length-1]; const hl={}; if(last){ hl[last.from]='last'; hl[last.to]='last'; }
    let v='';
    if(done||view==='full') v=boardHTML({get:getterFromGame(g),hl});
    else if(view==='empty') v=boardHTML({pieces:false});
    if(!done&&(view==='list'||view==='empty'||view==='blind')) v+=view==='blind'?`<div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Позиция — кнопкой «Прочитать позицию».')}</div>`
      :`<div class="card plist"><div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div></div>`;
    $('#mpv').innerHTML=v; info();
  }
  const read=()=>speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'.',true);
  function fail(why){ done=true; recordPuzzle(item,ctx.sec,ctx.tid,3); setStatus(why); speak(why); render();
    $('#after').innerHTML=`<div class="row" style="margin-top:10px"><button class="btn primary wide" id="again">${t('Ещё раз')}</button><button class="btn wide" id="nx3">${t('Дальше')}</button></div>`;
    on('again','click',()=>matePlayer(item,ctx,nav)); on('nx3','click',nav.next); }
  async function reply(){
    busy=true; setStatus(t('Соперник думает…'));
    const m=await Builtin.move(g.fen(),3,0);
    if(done||!root.isConnected) return;
    busy=false;
    if(!m){ fail(t('Пат — ничья. Оставляй королю свободное поле, пока не готов матовать.')); return; }
    const mv=g.move({from:m.from,to:m.to,promotion:m.promotion||'q'});
    render(); speak(sanSpeech(mv.san));
    if(mv.captured){ fail(t('Король соперника забрал фигуру. Держи фигуры под защитой или подальше от него.')); return; }
    if(g.in_draw()||g.in_stalemate()){ fail(drawWhy(g)); return; }
    setStatus(t('Соперник: {m}. Твой ход.',{m:nota(mv.san)}));
  }
  const input=bindMoveInput({
    g:()=>g,
    canMove:()=>!busy&&!done,
    setStatus,
    onError:x=>{ setStatus(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:x})); buzz('bad'); },
    onMove:mv=>{
      const res=g.move({from:mv.from,to:mv.to,promotion:mv.promotion||'q'}); if(!res) return;
      made++; render();
      if(g.in_checkmate()){ done=true; recordPuzzle(item,ctx.sec,ctx.tid,peeks?2:1); buzz('ok'); speak(tv('Мат!')); setStatus(t('Мат за {n} ходов!',{n:made})); render(); afterSolved(ctx,nav); return; }
      if(g.in_draw()||g.in_stalemate()){ fail(drawWhy(g)); return; }
      if(made>=item.limit){ fail(t('Ходы закончились — мата нет. Попробуй ещё раз: сначала прижми короля к краю.')); return; }
      reply();
    }
  });
  void input;
  $$('#mvs button').forEach(b=>{ b.onclick=()=>{ view=b.dataset.v; S.settings.pzView=view; save(); $$('#mvs button').forEach(x=>x.classList.toggle('on',x===b)); render(); if(view==='blind') read(); }; });
  on('rep','click',read);
  on('peek','click',()=>{ if(done) return; peeks++; const ov=overlay(`<div class="muted">${t('Подсмотр')} · ${peeks}</div>${boardHTML({get:getterFromGame(g)})}<div class="muted small">${t('Запоминай, через 3 секунды скроется')}</div>`); setTimeout(()=>ov.remove(),3000); ov.onclick=()=>ov.remove(); });
  on('rst','click',()=>matePlayer(item,ctx,nav));
  render(); setStatus(t('Твой ход.')); if(view==='blind') read();
}
