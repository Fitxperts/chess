/* ============================== курс «Правила шахмат» ==============================
   16 уроков для того, кто впервые видит доску: короткое объяснение своими словами и задания с проверкой.
   Задания строятся детерминированно (одни и те же при каждом открытии), кроме урока «Мат» — он берёт
   самые простые задачи «мат в 1» из базы Lichess (CC0). Каждое задание можно решать и вслепую. */

const COURSE = [
  {id:'board', title:'Доска и координаты', text:'Доска — 8 на 8 полей. Вертикали подписаны буквами от a до h, горизонтали — цифрами от 1 до 8. Поле называют буквой и цифрой: e4, a1, h8. Белые играют снизу, и правое нижнее поле у них всегда светлое.'},
  {id:'setup', title:'Расстановка', text:'Ладьи стоят в углах, рядом с ними кони, дальше слоны. Ферзь любит свой цвет: белый на d1, чёрный на d8. Короли — на e1 и e8. Пешки занимают вторую и седьмую горизонтали.'},
  {id:'rook', title:'Ладья', text:'Ладья ходит по прямой — по горизонтали или вертикали — на любое число свободных полей.'},
  {id:'bishop', title:'Слон', text:'Слон ходит по диагонали на любое число полей и всю партию остаётся на полях одного цвета.'},
  {id:'queen', title:'Ферзь', text:'Ферзь — самая сильная фигура: ходит и как ладья, и как слон.'},
  {id:'king', title:'Король', text:'Король ходит на одно поле в любую сторону. Его нельзя ставить под удар.'},
  {id:'knight', title:'Конь', text:'Конь ходит буквой «Г»: два поля прямо и одно в сторону. Он единственный перепрыгивает фигуры.'},
  {id:'pawn', title:'Пешка', text:'Пешка идёт только вперёд на одно поле. Со своего начального поля может сразу пойти на два.'},
  {id:'pawncap', title:'Пешка бьёт наискосок', text:'Ходит пешка прямо, а бьёт — на одно поле вперёд по диагонали. Фигуру прямо перед собой она взять не может.'},
  {id:'check', title:'Шах', text:'Шах — нападение на короля. Найди ход, после которого фигура атакует короля соперника.'},
  {id:'escape', title:'Как уйти от шаха', text:'От шаха спасают три способа: уйти королём, закрыться своей фигурой или забрать фигуру, которая шахует. Другие ходы под шахом запрещены.'},
  {id:'mate', title:'Мат', text:'Мат — шах, от которого нет защиты. Кто поставил мат, тот выиграл партию.'},
  {id:'castle', title:'Рокировка', text:'Король встаёт на два поля к ладье, а ладья перепрыгивает через него. Можно, если король и ладья ещё не ходили, между ними пусто, король не под шахом и не проходит битое поле.'},
  {id:'enpassant', title:'Взятие на проходе', text:'Если пешка соперника прыгнула на два поля и встала рядом с твоей, следующим ходом её можно забрать так, будто она сделала один шаг.'},
  {id:'promo', title:'Превращение пешки', text:'Пешка, дошедшая до последней горизонтали, превращается в любую фигуру, кроме короля. Обычно выбирают ферзя.'},
  {id:'result', title:'Мат, пат или игра продолжается?', text:'Пат — у стороны нет ни одного хода, но и шаха нет. Это ничья. Если шах и ходов нет — мат. Если ходы есть — игра продолжается.'},
];
const SETUP_Q=[['Где стоит белый ферзь?','d1'],['Где стоит чёрный король?','e8'],['Где стоит белый король?','e1'],['Где стоит чёрный ферзь?','d8'],['Где стоит белая ладья ферзевого фланга?','a1'],['Где стоит белый слон рядом с королём?','f1']];

/* позиция из списка фигур; null, если позиция незаконна: пешка на первой или последней горизонтали, два на одном поле,
   под шахом король стороны, которая не ходит */
function mkPos(list,turn){
  const g=new Chess(); g.clear();
  for(const [s,type,color] of list){ if(type==='p'&&(s[1]==='1'||s[1]==='8')) return null; if(g.get(s)) return null; if(!g.put({type,color},s)) return null; }
  const fen=g.fen().split(' ')[0]+' '+turn+' - -';
  const other=new Chess(fen.replace(' '+turn+' ',' '+(turn==='w'?'b':'w')+' ')+' 0 1');
  if(other.in_check()) return null;   // у того, кто не ходит, король не может быть под шахом
  return fen;
}
function freeSq(r,used,ok){ for(let k=0;k<80;k++){ const s=sPick(r,ALL_SQ); if(!used.has(s)&&(!ok||ok(s))){ used.add(s); return s; } } return null; }
const edgeRank=s=>s[1]==='1'||s[1]==='8';

function genPawnCap(i){
  const r=seeded('pcap-'+i);
  for(let t=0;t<800;t++){
    const used=new Set(); const f=1+Math.floor(r()*6), rk=2+Math.floor(r()*4);
    const pw=FILES[f]+rk; used.add(pw);
    const side=r()<.5?-1:1; const tgt=FILES[f+side]+(rk+1); used.add(tgt);
    const block=FILES[f]+(rk+1); used.add(block);
    const wk=freeSq(r,used,s=>!edgeRank(s)||s[1]==='1'), bk=freeSq(r,used,s=>kdist(s,wk)>1);
    if(!wk||!bk) continue;
    const fen=mkPos([[pw,'p','w'],[tgt,sPick(r,['n','b','r','q']),'b'],[block,sPick(r,['p','n','b']),'b'],[wk,'k','w'],[bk,'k','b']],'w');
    if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(g.in_check()) continue;
    const m=g.moves({verbose:true}).find(x=>x.from===pw&&x.to===tgt); if(!m) continue;
    return {id:'c-pc-'+i, gen:'drill', goal:'pawncap', fen, moves:[pw+tgt], pre:false, rating:300};
  }
  return null;
}
function genEscape(i){
  const r=seeded('esc-'+i);
  for(let t=0;t<2000;t++){
    const used=new Set(); const wk=freeSq(r,used), bk=freeSq(r,used,s=>kdist(s,wk)>1);
    const att=freeSq(r,used), at=sPick(r,['r','q','b','n']);
    const nw0=i%3===0?0:1;
    const list=[[wk,'k','w'],[bk,'k','b'],[att,at,'b']];
    const nw=nw0+Math.floor(r()*2); for(let k=0;k<nw;k++){ const s=freeSq(r,used,x=>!edgeRank(x)); if(s) list.push([s,sPick(r,['p','n','b','r']),'w']); }
    const fen=mkPos(list,'w'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(!g.in_check()||g.in_checkmate()) continue;
    const ms=g.moves({verbose:true}); if(ms.length<2||ms.length>7) continue;
    // три способа из урока: 1 — закрыться фигурой, 2 — забрать шахующую фигуру, 3 — только ход королём
    const kind=i%3, block=ms.some(m=>m.piece!=='k'&&!m.captured), take=ms.some(m=>m.piece!=='k'&&m.captured===at);
    if((kind===1&&!block)||(kind===2&&!take)||(kind===0&&(block||take))) continue;
    return {id:'c-es-'+i, gen:'drill', goal:'escape', fen, moves:[ms[0].from+ms[0].to+(ms[0].promotion||'')], pre:false, rating:320};
  }
  return null;
}
function genCastle(i){
  const r=seeded('castle-'+i); const king=i%2===1;
  for(let t=0;t<800;t++){
    const used=new Set(['e1','h1','a1','f1','g1','b1','c1','d1']);
    const list=[['e1','k','w'],[king?'h1':'a1','r','w']];
    for(const s of (king?['f2','g2','h2']:['a2','b2','c2'])){ list.push([s,'p','w']); used.add(s); }
    const bk=freeSq(r,used,s=>+s[1]>=6); if(!bk) continue; list.push([bk,'k','b']);
    for(let k=0;k<2;k++){ const s=freeSq(r,used,x=>+x[1]>=5&&+x[1]<=7); if(s) list.push([s,sPick(r,['p','n','b']),'b']); }
    let fen=mkPos(list,'w'); if(!fen) continue;
    fen=fen.replace(' w - -',' w '+(king?'K':'Q')+' -');
    const g=new Chess(fen+' 0 1'); if(g.in_check()) continue;
    const m=g.moves({verbose:true}).find(x=>x.flags.includes(king?'k':'q')); if(!m) continue;
    return {id:'c-ca-'+i, gen:'drill', goal:'castle', fen, moves:[m.from+m.to], pre:false, rating:350};
  }
  return null;
}
function genEnPassant(i){
  const r=seeded('ep-'+i);
  for(let t=0;t<800;t++){
    const f=1+Math.floor(r()*6), side=r()<.5?-1:1;
    const wp=FILES[f]+'5', bp=FILES[f+side]+'7', land=FILES[f+side]+'5', mid=FILES[f+side]+'6';
    const used=new Set([wp,bp,land,mid,FILES[f+side]+'6']);
    const wk=freeSq(r,used,s=>+s[1]<=3), bk=freeSq(r,used,s=>+s[1]>=7&&kdist(s,bp)>1);
    if(!wk||!bk) continue;
    const fen=mkPos([[wp,'p','w'],[bp,'p','b'],[wk,'k','w'],[bk,'k','b']],'b'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(!g.move({from:bp,to:land})) continue;
    const ep=g.moves({verbose:true}).find(x=>x.flags.includes('e')); if(!ep) continue;
    return {id:'c-ep-'+i, gen:'drill', goal:'ep', fen, moves:[bp+land, ep.from+ep.to], pre:true, rating:380};
  }
  return null;
}
function genPromo(i){
  const r=seeded('promo-'+i);
  for(let t=0;t<800;t++){
    const f=Math.floor(r()*8); const pw=FILES[f]+'7', top=FILES[f]+'8'; const used=new Set([pw,top]);
    const wk=freeSq(r,used,s=>+s[1]<=5), bk=freeSq(r,used,s=>+s[1]>=6&&s!==top&&Math.abs(FILES.indexOf(s[0])-f)>2);
    if(!wk||!bk) continue;
    const fen=mkPos([[pw,'p','w'],[wk,'k','w'],[bk,'k','b']],'w'); if(!fen) continue;
    const g=new Chess(fen+' 0 1'); if(g.in_check()) continue;
    if(!g.moves({verbose:true}).some(x=>x.from===pw&&x.promotion)) continue;
    return {id:'c-pr-'+i, gen:'drill', goal:'promo', fen, moves:[pw+top+'q'], pre:false, rating:300};
  }
  return null;
}
/* «мат / пат / игра»: позиция, где ходят чёрные; ответ проверяется правилами, а не таблицей */
function genResult(i){
  const want=['mate','play','stalemate','play','mate','stalemate'][(i-1)%6];
  const r=seeded('res-'+i);
  for(let t=0;t<30000;t++){
    const used=new Set();
    const bk=freeSq(r,used,s=>s[0]==='a'||s[0]==='h'||s[1]==='1'||s[1]==='8'); if(!bk) continue;
    const wk=freeSq(r,used,s=>kdist(s,bk)===2); if(!wk) continue;
    const list=[[bk,'k','b'],[wk,'k','w'],[freeSq(r,used,s=>kdist(s,bk)<=3),sPick(r,['q','r','q']),'w']];
    if(r()<.3){ const s=freeSq(r,used,x=>!edgeRank(x)); if(s) list.push([s,'p','w']); }
    if(list.some(x=>!x[0])) continue;
    const fen=mkPos(list,'b'); if(!fen) continue;
    const g=new Chess(fen+' 0 1');
    const got=g.in_checkmate()?'mate':g.in_stalemate()?'stalemate':'play';
    if(got!==want) continue;
    return {id:'c-rs-'+i, gen:'quiz', fen, answer:want, rating:350};
  }
  return null;
}
function genTap(i){
  const r=seeded('tap-'+i);
  return {id:'c-tp-'+i, gen:'tap', target:sPick(r,ALL_SQ), rating:100};
}

const courseCache=new Map();
function courseItems(lessonId,topics){
  const key=lessonId; if(courseCache.has(key)) return courseCache.get(key);
  const n=(c,f)=>{ const out=[]; for(let i=1;i<=c;i++){ const x=f(i); if(x) out.push(x); } return out; };
  const stars=(p,c)=>n(c,i=>{ const x=genStars(p,i); return x?Object.assign({},x,{id:'c-st-'+p+'-'+i}):null; });
  let items;
  switch(lessonId){
    case 'board': items=n(6,genTap); break;
    case 'setup': items=SETUP_Q.map(([q,s],k)=>({id:'c-su-'+(k+1), gen:'tap', target:s, q, rating:120})); break;
    case 'rook': items=stars('r',3); break;
    case 'bishop': items=stars('b',3); break;
    case 'queen': items=stars('q',3); break;
    case 'king': items=stars('k',3); break;
    case 'knight': items=stars('n',3); break;
    case 'pawn': items=stars('p',2); break;
    case 'pawncap': items=n(4,genPawnCap); break;
    case 'check': items=n(4,i=>{ const x=genCheck(i); return x?Object.assign({},x,{id:'c-ch-'+i}):null; }); break;
    case 'escape': items=n(4,genEscape); break;
    case 'mate': items=((topics&&topics.firstmate)||[]).slice(0,5).map(x=>Object.assign({},x,{id:'c-m-'+x.id, gen:'drill', goal:'mate'})); break;   // свой id: тема «Первый мат» и рейтинг по ней не трогаются
    case 'castle': items=n(3,genCastle); break;
    case 'enpassant': items=n(3,genEnPassant); break;
    case 'promo': items=n(3,genPromo); break;
    case 'result': items=n(6,genResult); break;
    default: items=[];
  }
  if(lessonId!=='mate'||items.length) courseCache.set(key,items);
  return items;
}
function courseAll(topics){ return [].concat(...COURSE.map(l=>courseItems(l.id,topics))); }
const solvedSt = id => pzStatus(id)===1||pzStatus(id)===2;

function courseScreen(){
  screen(`<div class="col">${topBar(t('Правила шахмат'))}<p class="muted">${t('Курс для тех, кто впервые видит доску. 16 коротких уроков, в каждом — задания с проверкой.')}</p><div id="cl"><div class="card empty">${t('Загружаю задачи…')}</div></div></div>`);
  bindBack(()=>{ if(courseFromSchool){ courseFromSchool=false; schoolScreen(); } else catalogScreen('basics'); });
  loadSection('basics').then(topics=>{
    const rows=COURSE.map((l,i)=>{ const it=courseItems(l.id,topics); const d=it.filter(x=>solvedSt(x.id)).length;
      return `<button class="step" data-l="${i}"><div class="num${it.length&&d===it.length?' done':''}">${i+1}</div><div class="body"><div class="t">${t(l.title)}</div></div><div class="best">${d}/${it.length}</div><span class="chev">${ico('chev')}</span></button>`; }).join('');
    const next=Math.max(0,COURSE.findIndex(l=>courseItems(l.id,topics).some(x=>!solvedSt(x.id))));
    $('#cl').innerHTML=`<button class="btn primary wide" id="cgo">${t('Продолжить: {l}',{l:t(COURSE[next].title)})}</button><div class="path" style="margin-top:12px">${rows}</div>`;
    on('cgo','click',()=>lessonScreen(next,topics));
    $$('#cl .step').forEach(b=>{ b.onclick=()=>lessonScreen(+b.dataset.l,topics); });
  }).catch(()=>{ $('#cl').innerHTML=`<div class="card empty">${t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')}</div>`; });
}
function lessonScreen(i,topics){
  const l=COURSE[i]; if(!l){ courseScreen(); return; }
  const items=courseItems(l.id,topics);
  const first=Math.max(0,items.findIndex(x=>!solvedSt(x.id)));
  screen(`<div class="col">${topBar(t('Урок {n}',{n:i+1}))}<h2>${t(l.title)}</h2><div class="card coach"><div>${t(l.text)}</div></div>
    <div class="tgrid">${items.map((x,k)=>`<button class="tcell ${solvedSt(x.id)?'ok':pzStatus(x.id)===3?'bad':''}" data-i="${k}"><b>${k+1}</b><span>${solvedSt(x.id)?'✓':'—'}</span></button>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn primary wide" id="lgo">${t('Начать')}</button>${i+1<COURSE.length?`<button class="btn wide" id="lnx">${t('Следующий урок')}</button>`:''}</div></div>`);
  bindBack(courseScreen);
  const ctx={sec:'basics', tid:'rules', lesson:l, back:()=>lessonScreen(i,topics), done:()=>i+1<COURSE.length?lessonScreen(i+1,topics):courseScreen(), allDone:()=>items.every(x=>solvedSt(x.id))};
  on('lgo','click',()=>playList(items,first,ctx));
  on('lnx','click',()=>lessonScreen(i+1,topics));
  $$('.tcell').forEach(b=>{ b.onclick=()=>playList(items,+b.dataset.i,ctx); });
}

/* после решения: «Урок пройден», только если решены все задания урока; иначе — дальше по списку */
function afterSolved(ctx,nav){
  const all=ctx.allDone&&ctx.allDone();
  $('#after').innerHTML=`<div class="row" style="margin-top:10px"><button class="btn primary wide" id="nx2">${all?t('Урок пройден'):t('Дальше')}</button></div>`;
  on('nx2','click',all&&ctx.done?ctx.done:nav.next);
}

/* ---------- «найди поле» ---------- */
function tapPlayer(item,ctx,nav){
  let errors=0, done=false;
  const q=item.q?t(item.q):t('Найди поле {s}',{s:item.target});
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="pill">${t('задача {i} из {n}',{i:nav.i+1,n:nav.n})}</span></div>
    <div class="gwrap"><div class="gleft"><div id="tv"></div></div><div class="gright">
    <div class="card coach"><div class="muted small">${t(ctx.lesson.title)}</div><div class="disp" style="font-size:22px;margin-top:4px">${esc(q)}</div></div>
    <div class="status" id="status" aria-live="polite"></div>
    <div id="tin" class="inputrow"><input id="tinp" placeholder="${t('Поле, например d5 или «дэ пять»')}" aria-label="${t('Поле')}" autocomplete="off" maxlength="30"><button class="btn primary" id="tgo">${t('Ответить')}</button></div>
    <div id="after"></div></div></div>`,'wide');
  on('back','click',nav.back);
  const setStatus=x=>{ $('#status').textContent=x; };
  const view=S.settings.pzView;
  function render(){
    const hl={}; if(done) hl[item.target]='hl';
    if((view==='list'||view==='blind')&&!done){ $('#tv').innerHTML=`<div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Назови поле голосом или напиши его.')}</div>`; return; }
    $('#tv').innerHTML=boardHTML({get:()=>null,pieces:false,coords:!item.q||done,click:!done,hl,id:'tb'})+`<p class="muted small center">${item.q?t('Подписей нет — вспоминай расстановку.'):t('Нажми на поле или введи его название.')}</p>`;
    const b=$('#tb'); if(b&&!done) b.querySelectorAll('.sq').forEach(el=>{ el.onclick=()=>answer(el.dataset.sq); });
  }
  function answer(s){
    if(done) return;
    if(s===item.target){ done=true; recordPuzzle(item,ctx.sec,ctx.tid,errors?2:1); buzz('ok'); speak(tv('Верно!')); setStatus(t('Верно: {s}.',{s}));
      $('#tin').style.display='none'; render();
      afterSolved(ctx,nav); return; }
    errors++; buzz('bad'); setStatus(t('Это {s}. Попробуй ещё.',{s})); speak(sqSpeech(s));
  }
  const submit=raw=>{ const x=(parseSpoken(raw)||normalizeTyped(raw)||'').match(/[a-h][1-8]/g); $('#tinp').value=''; if(!x){ setStatus(t('Назови поле, например d5')); return; } answer(x[x.length-1]); };
  on('tgo','click',()=>submit($('#tinp').value)); $('#tinp').addEventListener('keydown',e=>{ if(e.key==='Enter') submit(e.target.value); });
  render(); setStatus(''); if(S.settings.voice) speak(item.q?tv(item.q):sqSpeech(item.target));
}

/* ---------- «мат, пат или игра» ---------- */
function quizPlayer(item,ctx,nav){
  const g=new Chess(item.fen+' 0 1'); let errors=0, done=false; const view=S.settings.pzView;
  // свой вопрос и варианты (курсы) или «мат, пат или игра» (правила)
  const custom=!!item.opts;
  const opts=custom?item.opts.map(([k,x])=>[k,item.sanOpts?nota(x):t(x)]):[['mate',t('Мат')],['stalemate',t('Пат')],['play',t('Игра продолжается')]];
  const side=item.side||'b';
  const prompt=custom?t(item.q,item.qv||{}):t('Ходят чёрные. Что на доске?');
  const hl={}; if(item.hl) hl[item.hl]='hl';
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="pill">${t('задача {i} из {n}',{i:nav.i+1,n:nav.n})}</span></div>
    <div class="gwrap"><div class="gleft"><div id="qv"></div></div><div class="gright">
    <div class="card coach"><div class="muted small">${t(ctx.lesson?ctx.lesson.title:'Задача')}</div><div>${esc(prompt)}</div></div>
    <div class="status" id="status" aria-live="polite"></div>
    <div class="row wrap" id="qa">${opts.map(([k,x])=>`<button class="btn wide" data-a="${esc(k)}">${esc(x)}</button>`).join('')}</div><div id="after"></div></div></div>`,'wide');
  on('back','click',nav.back);
  const setStatus=x=>{ $('#status').textContent=x; };
  const turnSay=side==='w'?tv('Ход белых.'):tv('Ход чёрных.');
  const read=()=>speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+turnSay,true);
  if(view==='blind') $('#qv').innerHTML=`<div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Позиция — кнопкой «Прочитать позицию».')}</div><button class="btn wide" id="qrep" style="margin-top:8px">${ico('ear')} ${t('Прочитать позицию')}</button>`;
  else if(view==='list'||view==='empty') $('#qv').innerHTML=`<div class="card plist"><div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div></div>`;
  else $('#qv').innerHTML=boardHTML({get:getterFromGame(g),flip:side==='b'&&custom,hl});
  on('qrep','click',read);
  if(view==='blind') read();
  $$('#qa button').forEach(b=>{ b.onclick=()=>{
    if(done) return;
    if(b.dataset.a===item.answer){ done=true; recordPuzzle(item,ctx.sec,ctx.tid,errors?2:1); buzz('ok'); b.classList.add('primary');
      const why=custom?t(item.why,item.whyv||{}):{mate:t('Король под шахом, и уйти некуда — мат.'),stalemate:t('Шаха нет, но ходов у чёрных тоже нет — пат, ничья.'),play:t('У чёрных есть ходы — партия продолжается.')}[item.answer];
      setStatus(t('Верно!')+' '+why); speak(tv('Верно!')+' '+why);
      $('#qv').innerHTML=boardHTML({get:getterFromGame(g),flip:side==='b'&&custom,hl});
      afterSolved(ctx,nav); return; }
    errors++; buzz('bad'); b.disabled=true;
    if(custom){ const why=t(item.why,item.whyv||{}); setStatus(t('Нет.')+' '+why); speak(tv('Нет.')+' '+why); }
    else { setStatus(t('Нет. Посмотри: есть ли шах и есть ли у чёрных ходы?')); speak(tv('Нет. Посмотри: есть ли шах и есть ли у чёрных ходы?')); }
  }; });
}
