/* Школа: обучение по уровням — от правил до мастера. Уровень = уроки по темам каталога, в каждом уроке —
   задачи своего диапазона Эло из открытой базы Lichess (те же задачи, что в «Задачах по темам», прогресс общий).
   Уровень 1 — курс «Правила шахмат» (src/course.js). */
const SCHOOL = [
  {id:'s0', title:'Новичок', desc:'Правила: как ходят фигуры, шах, мат, рокировка.', course:true},
  {id:'s1', title:'Начинающий', desc:'Первые взятия, мат в один ход, вилка и связка.', lo:0, hi:800, lessons:[
    ['basics','hanging'],['basics','firstmate'],['basics','onemove'],['mate','m1'],['tactics','fork'],['tactics','pin'],['mate','backrank'],['endgame','promotion'],['tactics','trapped'],['mate','m2'],['openings','italian'],['strategy','crushing']]},
  {id:'s2', title:'Любитель', desc:'Двойные удары, мат в два хода, простые окончания.', lo:800, hi:1200, lessons:[
    ['tactics','fork'],['tactics','pin'],['tactics','skewer'],['tactics','discovered'],['tactics','doublecheck'],['mate','m2'],['mate','backrank'],['mate','smothered'],['endgame','pawn'],['endgame','rook'],['endgame','promotion'],['openings','ruylopez'],['openings','sicilian'],['strategy','advantage']]},
  {id:'s3', title:'Клубный игрок', desc:'Отвлечение и завлечение, типовые маты, ладейные окончания.', lo:1200, hi:1600, lessons:[
    ['tactics','deflection'],['tactics','attraction'],['tactics','capdef'],['tactics','trapped'],['tactics','xray'],['tactics','intermezzo'],['mate','m3'],['mate','anastasia'],['mate','arabian'],['mate','hook'],['endgame','rook'],['endgame','advanced'],['endgame','queen'],['openings','french'],['openings','qgambit'],['strategy','defensive'],['strategy','long']]},
  {id:'s4', title:'Сильный игрок', desc:'Жертвы, атака на короля, тонкие окончания и расчёт.', lo:1600, hi:2000, lessons:[
    ['tactics','interference'],['tactics','clearance'],['tactics','sacrifice'],['tactics','exposedking'],['tactics','intermezzo'],['mate','m3'],['mate','boden'],['mate','doublebishop'],['mate','dovetail'],['mate','kingside'],['endgame','bishop'],['endgame','knight'],['endgame','zugzwang'],['openings','kingsindian'],['openings','slav'],['strategy','quiet'],['strategy','advantage'],['strategy','verylong']]},
  {id:'s5', title:'Мастер', desc:'Задачи от 2000 Эло: длинные варианты, тихие ходы, защита.', lo:2000, hi:9999, lessons:[
    ['tactics','sacrifice'],['tactics','deflection'],['tactics','interference'],['mate','m4'],['mate','kingside'],['mate','queenside'],['endgame','queenrook'],['endgame','under'],['endgame','zugzwang'],['endgame','pawn'],['openings','english'],['openings','carokann'],['strategy','quiet'],['strategy','verylong'],['strategy','defensive']]},
];
const SCHOOL_TASKS=6;
let courseFromSchool=false;
/* задачи урока: первые SCHOOL_TASKS задач темы в диапазоне уровня, по возрастанию сложности */
function schoolItems(lv,all,k){
  const [sec,tid]=lv.lessons[k]; const pool=(all[sec]&&all[sec][tid])||[];
  return pool.filter(x=>x.rating>=lv.lo&&x.rating<lv.hi).sort((a,b)=>a.rating-b.rating||(a.id<b.id?-1:1)).slice(0,SCHOOL_TASKS);
}
function schoolLoad(){
  const secs=[...new Set([].concat(...SCHOOL.filter(l=>l.lessons).map(l=>l.lessons.map(x=>x[0]))))];
  return Promise.all(secs.map(s=>loadSection(s))).then(arr=>{ const all=Object.create(null); secs.forEach((s,i)=>{ all[s]=arr[i]; }); return all; });
}
function schoolLevelProgress(lv,all){
  if(lv.course){ const it=courseAll(all.basics); return [it.filter(x=>solvedSt(x.id)).length, it.length]; }
  let d=0,n=0; lv.lessons.forEach((_,k)=>{ const it=schoolItems(lv,all,k); n+=it.length; d+=it.filter(x=>solvedSt(x.id)).length; });
  return [d,n];
}
function schoolScreen(){
  screen(`<div class="col">${topBar(t('Школа'))}<p class="muted">${t('Шесть уровней: от правил до задач мастера. Проходи по порядку или начни со своего.')}</p><div id="scl"><div class="card empty">${t('Загружаю задачи…')}</div></div><div id="crs"></div></div>`);
  bindBack();
  schoolLoad().then(all=>{
    if(!$('#scl')) return;
    const prog=SCHOOL.map(lv=>schoolLevelProgress(lv,all));
    const next=Math.max(0,prog.findIndex(([d,n])=>d<n));
    $('#scl').innerHTML=`<button class="btn primary wide" id="sgo">${t('Продолжить: {l}',{l:t(SCHOOL[next].title)})}</button><div class="path" style="margin-top:12px">${SCHOOL.map((lv,i)=>{ const [d,n]=prog[i];
      return `<button class="step" data-lv="${i}"><div class="num${n&&d===n?' done':''}">${i+1}</div><div class="body"><div class="t">${t(lv.title)}</div><div class="muted small">${t(lv.desc)}</div></div><div class="best">${d}/${n}</div><span class="chev">${ico('chev')}</span></button>`; }).join('')}</div>`;
    coursesBlock();
    const open=i=>{ if(SCHOOL[i].course){ courseFromSchool=true; courseScreen(); } else schoolLevel(i,all); };
    on('sgo','click',()=>open(next));
    $$('#scl .step').forEach(b=>{ b.onclick=()=>open(+b.dataset.lv); });
  }).catch(()=>{ if(!$('#scl')) return;
    $('#scl').innerHTML=`<div class="card empty">${t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')}</div><button class="btn wide" id="sre">${t('Ещё раз')}</button>`; on('sre','click',schoolScreen); });
}
function schoolLevel(i,all){
  const lv=SCHOOL[i]; if(!lv||lv.course){ schoolScreen(); return; }
  const lessons=lv.lessons.map((x,k)=>({k,sec:x[0],tid:x[1],tp:findTopic(x[0],x[1]),items:schoolItems(lv,all,k)})).filter(l=>l.tp&&l.items.length>=3);
  const done=l=>l.items.filter(x=>solvedSt(x.id)).length;
  const next=Math.max(0,lessons.findIndex(l=>done(l)<l.items.length));
  screen(`<div class="col">${topBar(t('Уровень {n}',{n:i+1}))}<h2>${t(lv.title)}</h2><p class="muted">${t(lv.desc)} ${lv.hi>=9999?t('Эло от {a}',{a:lv.lo}):t('Эло до {b}',{b:lv.hi})}.</p>
    <button class="btn primary wide" id="slgo">${t('Продолжить: {l}',{l:t(lessons[next].tp.title)})}</button>
    <div class="path" style="margin-top:12px">${lessons.map((l,n)=>`<button class="step" data-n="${n}"><div class="num${done(l)===l.items.length?' done':''}">${n+1}</div><div class="body"><div class="t">${t(l.tp.title)}</div></div><div class="best">${done(l)}/${l.items.length}</div><span class="chev">${ico('chev')}</span></button>`).join('')}</div></div>`);
  bindBack(schoolScreen);
  const play=n=>{ const l=lessons[n]; const first=Math.max(0,l.items.findIndex(x=>!solvedSt(x.id)));
    playList(l.items,first,{sec:l.sec,tid:l.tid,back:()=>schoolLevel(i,all),done:()=>schoolLevel(i,all),allDone:()=>l.items.every(x=>solvedSt(x.id))}); };
  on('slgo','click',()=>play(next));
  $$('.step[data-n]').forEach(b=>{ b.onclick=()=>play(+b.dataset.n); });
}
