/* ============================== задачи по темам (каталог) ==============================
   Разделы и темы — как в школах на сайтах задач: «Шахматы с нуля», «Тактика», «Матовая атака»,
   «Эндшпиль», «Дебюты», «Стратегия». Задачи — открытая база Lichess (CC0), public/puzzles/<раздел>.json,
   сборка — tools/build_puzzles.py. «Собери звёзды» и «Шах» строятся здесь же, детерминированно.
   Каждую задачу можно решать в четырёх видах: доска, пустая доска, список фигур, полностью вслепую. */

const CATALOG = [
  {id:'basics', title:'Шахматы с нуля', desc:'Как ходят фигуры, шах, первые взятия и маты. Начни здесь, если только учишься.', topics:[
    {id:'rules', gen:'course', title:'Правила шахмат', desc:'Курс из 16 уроков для того, кто впервые видит доску.'},
    {id:'st-r', gen:'stars', p:'r', title:'Ладья', desc:'Собери все звёзды ладьёй за наименьшее число ходов.'},
    {id:'st-b', gen:'stars', p:'b', title:'Слон', desc:'Слон ходит по диагоналям и не меняет цвет поля.'},
    {id:'st-q', gen:'stars', p:'q', title:'Ферзь', desc:'Ферзь ходит как ладья и слон вместе.'},
    {id:'st-k', gen:'stars', p:'k', title:'Король', desc:'Король ходит на одно поле в любую сторону.'},
    {id:'st-n', gen:'stars', p:'n', title:'Конь', desc:'Конь ходит буквой «Г» и перепрыгивает фигуры.'},
    {id:'st-p', gen:'stars', p:'p', title:'Пешка', desc:'Пешка идёт вперёд; с начального поля — на одно или два поля.'},
    {id:'check', gen:'check', title:'Шах', desc:'Объяви шах королю соперника одним ходом.'},
    {id:'hanging', title:'Съешь фигуру соперника', desc:'Найди фигуру, которую соперник оставил без защиты, и забери её.'},
    {id:'count', gen:'see', title:'Считай нападения и защиты', desc:'Выгодно ли брать? Посчитай, сколько бьёт и сколько защищает.'},
    {id:'save', gen:'save', title:'Не оставляй фигуру под боем', desc:'Твоя фигура под ударом — спаси её.'},
    {id:'heavymate', gen:'mateplay', title:'Мат тяжёлыми фигурами', desc:'Ладьи и ферзь против короля: мат «лесенкой» против защищающегося соперника.'},
    {id:'firstmate', title:'Первый мат', desc:'Поставь мат в один ход.'},
    {id:'onemove', title:'Лучший ход', desc:'Один точный ход решает задачу.'},
  ]},
  {id:'tactics', title:'Тактика', desc:'Партии до 2000 рейтинга чаще всего решает тактика. Здесь — основные приёмы.', topics:[
    {id:'fork', title:'Вилка', desc:'Одна фигура нападает сразу на две.'},
    {id:'pin', title:'Связка', desc:'Фигура не может уйти: за ней стоит более ценная.'},
    {id:'skewer', title:'Сквозной удар', desc:'Нападение на ценную фигуру, за которой стоит другая.'},
    {id:'discovered', title:'Вскрытое нападение', desc:'Уходит одна фигура — нападает другая.'},
    {id:'doublecheck', title:'Двойной шах', desc:'Шах сразу двумя фигурами: спасает только ход королём.'},
    {id:'deflection', title:'Отвлечение', desc:'Уведи защитника с важного поля.'},
    {id:'attraction', title:'Завлечение', desc:'Заставь фигуру соперника встать на плохое поле.'},
    {id:'interference', title:'Перекрытие', desc:'Встань между фигурой соперника и тем, что она защищает.'},
    {id:'clearance', title:'Освобождение линии', desc:'Убери свою фигуру с дороги, чтобы сыграла другая.'},
    {id:'capdef', title:'Уничтожение защиты', desc:'Забери фигуру, которая защищает главную цель.'},
    {id:'trapped', title:'Ловля фигуры', desc:'Фигуре соперника некуда уйти.'},
    {id:'xray', title:'Рентген', desc:'Фигура действует сквозь другую.'},
    {id:'intermezzo', title:'Промежуточный ход', desc:'Перед ожидаемым ходом — сначала сильная угроза.'},
    {id:'sacrifice', title:'Жертва', desc:'Отдай материал ради атаки или большего выигрыша.'},
    {id:'exposedking', title:'Открытый король', desc:'Король без прикрытия — атакуй его.'},
  ]},
  {id:'mate', title:'Матовая атака', desc:'Видеть угрозы королю, слабости его укрытия и доводить атаку до мата.', topics:[
    {id:'m1', title:'Мат в 1 ход', desc:'Найди ход, после которого нет защиты.'},
    {id:'m2', title:'Мат в 2 хода', desc:'Первый ход — и мат неизбежен.'},
    {id:'m3', title:'Мат в 3 хода', desc:'Форсированная атака на три хода.'},
    {id:'m4', title:'Мат в 4–5 ходов', desc:'Длинная форсированная атака.'},
    {id:'backrank', title:'Мат на последней горизонтали', desc:'Король заперт своими пешками.'},
    {id:'smothered', title:'Спёртый мат', desc:'Конь матует короля, окружённого своими фигурами.'},
    {id:'anastasia', title:'Мат Анастасии', desc:'Конь и ладья (или ферзь) у края доски.'},
    {id:'arabian', title:'Арабский мат', desc:'Конь и ладья против короля в углу.'},
    {id:'hook', title:'Мат «крючком»', desc:'Ладья, конь и пешка вместе.'},
    {id:'boden', title:'Мат Бодена', desc:'Два слона на скрещённых диагоналях.'},
    {id:'doublebishop', title:'Мат двумя слонами', desc:'Слоны рядом на соседних диагоналях.'},
    {id:'dovetail', title:'Мат «ласточкин хвост»', desc:'Ферзь вплотную к королю, отступление закрыто своими фигурами.'},
    {id:'kingside', title:'Атака на королевском фланге', desc:'Ломай укрытие короля после короткой рокировки.'},
    {id:'queenside', title:'Атака на ферзевом фланге', desc:'Атака на короля после длинной рокировки.'},
  ]},
  {id:'endgame', title:'Эндшпиль', desc:'Здесь учатся точно считать, активно играть королём и превращать перевес в победу.', topics:[
    {id:'pawn', title:'Пешечный эндшпиль', desc:'Оппозиция, правило квадрата, прорыв.'},
    {id:'rook', title:'Ладейный эндшпиль', desc:'Самый частый эндшпиль в партиях.'},
    {id:'bishop', title:'Слоновый эндшпиль', desc:'Слоны, пешки и цвет полей.'},
    {id:'knight', title:'Коневой эндшпиль', desc:'Конь в окончании: прыжки и блокада.'},
    {id:'queen', title:'Ферзевый эндшпиль', desc:'Шахи, вечный шах и проходная.'},
    {id:'queenrook', title:'Ферзь и ладья', desc:'Окончания с ферзями и ладьями.'},
    {id:'promotion', title:'Превращение пешки', desc:'Доведи пешку до последней горизонтали.'},
    {id:'advanced', title:'Проходная пешка', desc:'Продвинутая пешка решает исход.'},
    {id:'under', title:'Слабое превращение', desc:'Иногда нужен конь, а не ферзь.'},
    {id:'zugzwang', title:'Цугцванг', desc:'Соперник вынужден ходить себе во вред.'},
  ]},
  {id:'openings', title:'Дебюты', desc:'Тактика, которая встречается в популярных дебютах: ловушки и наказание за ошибки.', topics:[
    {id:'italian', title:'Итальянская партия', desc:'1. e4 e5 2. Кf3 Кc6 3. Сc4'},
    {id:'ruylopez', title:'Испанская партия', desc:'1. e4 e5 2. Кf3 Кc6 3. Сb5'},
    {id:'scotch', title:'Шотландская партия', desc:'1. e4 e5 2. Кf3 Кc6 3. d4'},
    {id:'kingsgambit', title:'Королевский гамбит', desc:'1. e4 e5 2. f4'},
    {id:'vienna', title:'Венская партия', desc:'1. e4 e5 2. Кc3'},
    {id:'petrov', title:'Русская партия', desc:'1. e4 e5 2. Кf3 Кf6'},
    {id:'philidor', title:'Защита Филидора', desc:'1. e4 e5 2. Кf3 d6'},
    {id:'sicilian', title:'Сицилианская защита', desc:'1. e4 c5'},
    {id:'french', title:'Французская защита', desc:'1. e4 e6'},
    {id:'carokann', title:'Защита Каро-Канн', desc:'1. e4 c6'},
    {id:'scandinavian', title:'Скандинавская защита', desc:'1. e4 d5'},
    {id:'pirc', title:'Защита Пирца и Современная', desc:'1. e4 d6 / 1. e4 g6'},
    {id:'qgambit', title:'Ферзевый гамбит', desc:'1. d4 d5 2. c4'},
    {id:'slav', title:'Славянская защита', desc:'1. d4 d5 2. c4 c6'},
    {id:'kingsindian', title:'Староиндийская защита', desc:'1. d4 Кf6 2. c4 g6'},
    {id:'london', title:'Ферзевые пешечные начала', desc:'1. d4 d5 и Лондонская система'},
    {id:'english', title:'Английское начало', desc:'1. c4'},
    {id:'englund', title:'Гамбит Энглунда', desc:'1. d4 e5'},
  ]},
  {id:'strategy', title:'Стратегия и расчёт', desc:'Тихие ходы, защита и длинный расчёт — то, что отличает сильного игрока.', topics:[
    {id:'quiet', title:'Тихий ход', desc:'Без шаха и взятия, но сильнее всего.'},
    {id:'defensive', title:'Защита', desc:'Найди единственный ход, который спасает.'},
    {id:'equality', title:'Удержать равенство', desc:'Ты хуже — найди путь к ничьей.'},
    {id:'advantage', title:'Получить перевес', desc:'Ход, который даёт ощутимое преимущество.'},
    {id:'crushing', title:'Решающий удар', desc:'Ход, после которого позиция выиграна.'},
    {id:'long', title:'Расчёт на 3 хода', desc:'Посчитай вариант до конца.'},
    {id:'verylong', title:'Длинный вариант', desc:'Четыре хода и больше — тренировка счёта.'},
  ]},
];
const PZ_VIEWS=[['full','Доска'],['empty','Пустая доска'],['list','Список фигур'],['blind','Вслепую']];
const PZ_VIEW_HINTS={full:'Обычное решение на доске.',empty:'Сетка без фигур: ходы делаешь касанием полей, позицию держишь в голове.',list:'Доски нет — только список фигур. Расставь их в голове.',blind:'Ничего не видно. Позиция звучит голосом, повторить — кнопкой.'};
const ELO=[[0,600],[600,800],[800,1000],[1000,1200],[1200,1400],[1400,1600],[1600,1800],[1800,2000],[2000,2300],[2300,9999]];
const eloLabel = i => ELO[i][1]>=9999?ELO[i][0]+'+':`${ELO[i][0]}–${ELO[i][1]}`;
const eloOf = r => { for(let i=0;i<ELO.length;i++) if(r>=ELO[i][0]&&r<ELO[i][1]) return i; return ELO.length-1; };
const PZ_ID = /^[A-Za-z0-9_-]{1,20}$/;
const GEN_COUNT = {stars:8, check:12, see:12, save:10, mateplay:6};
const LAZY_GEN = new Set(['see','save','mateplay']);
/* id и рейтинг задач генераторов без построения позиций — для карточек и прогресса */
function genMeta(gen){
  const out=[]; for(let i=1;i<=GEN_COUNT[gen];i++){
    if(gen==='see') out.push({id:'g-see-'+i, rating:450+i*20});
    else if(gen==='save') out.push({id:'g-sv-'+i, rating:350+i*20});
    else if(gen==='mateplay'){ const n=Math.ceil(i/2); out.push({id:'k-mp-'+(i%2?'krr':'kqr')+'-'+n, rating:500+n*30}); }
  }
  return out;
}
const topicList=(tp,topics)=>LAZY_GEN.has(tp.gen)?genMeta(tp.gen):topics[tp.id];
const STORM_MODES=[[3,'3 минуты'],[5,'5 минут'],[0,'Без лимита']];

/* ---------- детерминированный случай: задача N темы всегда одна и та же ---------- */
function seeded(str){
  let h=1779033703^str.length; for(let i=0;i<str.length;i++){ h=Math.imul(h^str.charCodeAt(i),3432918353); h=h<<13|h>>>19; }
  let a=h>>>0;
  return ()=>{ a=a+0x6D2B79F5|0; let x=Math.imul(a^a>>>15,1|a); x=x+Math.imul(x^x>>>7,61|x)^x; return ((x^x>>>14)>>>0)/4294967296; };
}
const sPick = (r,a) => a[Math.floor(r()*a.length)];

/* ---------- «Собери звёзды» ---------- */
function pieceSteps(p,s){
  const f=fOf(s), r=rOf(s), out=[];
  if(p==='n'){ for(const [df,dr] of KN){ const x=sqAt(f+df,r+dr); if(x) out.push(x); } return out; }
  if(p==='k'){ for(const [df,dr] of KG){ const x=sqAt(f+df,r+dr); if(x) out.push(x); } return out; }
  if(p==='p'){ const a=sqAt(f,r+1); if(a) out.push(a); if(r===1) out.push(sqAt(f,3)); return out; }
  const dirs=p==='r'?DIRS.r:p==='b'?DIRS.b:DIRS.r.concat(DIRS.b);
  for(const [df,dr] of dirs){ for(let k=1;k<8;k++){ const x=sqAt(f+df*k,r+dr*k); if(!x) break; out.push(x); } }
  return out;
}
function pieceDist(p,a){
  const d=Object.create(null); d[a]=0; const q=[a];
  while(q.length){ const s=q.shift(); for(const x of pieceSteps(p,s)) if(!(x in d)){ d[x]=d[s]+1; q.push(x); } }
  return d;
}
/* наименьшее число ходов, чтобы обойти все звёзды (динамика по подмножествам, звёзд ≤ 8) */
function starsMinMoves(p,start,stars){
  const pts=[start].concat(stars), n=stars.length, D=pts.map(a=>pieceDist(p,a));
  const INF=1e9, full=(1<<n)-1, dp=Array.from({length:1<<n},()=>new Array(n).fill(INF));
  for(let j=0;j<n;j++){ const v=D[0][stars[j]]; if(v!==undefined) dp[1<<j][j]=v; }
  for(let m=1;m<=full;m++) for(let j=0;j<n;j++){ const c=dp[m][j]; if(c>=INF||!(m&(1<<j))) continue;
    for(let k=0;k<n;k++){ if(m&(1<<k)) continue; const v=D[j+1][stars[k]]; if(v===undefined) continue; const nm=m|(1<<k); if(c+v<dp[nm][k]) dp[nm][k]=c+v; } }
  const best=Math.min(...dp[full]); return best>=INF?null:best;
}
function genStars(p,i){
  const r=seeded('stars-'+p+'-'+i); const nStars=Math.min(7,1+Math.floor(i*0.9)+ (i>4?1:0));
  for(let tries=0;tries<400;tries++){
    let start, pool;
    if(p==='p'){ const f=FILES[Math.floor(r()*8)]; start=f+'2'; pool=['3','4','5','6','7','8'].map(x=>f+x); }
    else { start=sPick(r,ALL_SQ); const d=pieceDist(p,start); pool=ALL_SQ.filter(s=>s!==start&&d[s]!==undefined); }
    const stars=[]; const want=p==='p'?Math.min(nStars,4):nStars;
    while(stars.length<want&&pool.length){ const k=Math.floor(r()*pool.length); stars.push(pool.splice(k,1)[0]); }
    if(stars.length<want) continue;
    const min=starsMinMoves(p,start,stars);
    if(min===null||min<Math.max(1,Math.ceil(i/2))) continue;
    return {id:`g-st-${p}-${i}`, gen:'stars', p, start, stars:stars.sort(), limit:min, rating:200+i*40};
  }
  return null;
}
/* ---------- «Шах в один ход» ---------- */
function genCheck(i){
  const r=seeded('check-'+i);
  for(let tries=0;tries<1500;tries++){
    const g=new Chess(); g.clear(); const used=new Set();
    const put=(type,color)=>{ for(let k=0;k<40;k++){ const s=sPick(r,ALL_SQ); if(used.has(s)) continue; if(type==='p'&&(s[1]==='1'||s[1]==='8')) continue; if(g.put({type,color},s)){ used.add(s); return s; } } return null; };
    const bk=put('k','b'); const wkSq=ALL_SQ.filter(s=>kdist(s,bk)>=2); const wk=sPick(r,wkSq); g.put({type:'k',color:'w'},wk); used.add(wk);
    const wn=1+Math.floor(r()*Math.min(3,1+i/4)); for(let k=0;k<wn;k++) put(sPick(r,['q','r','b','n','r','b','n','p']),'w');
    const bn=Math.floor(r()*Math.min(4,i/3+1)); for(let k=0;k<bn;k++) put(sPick(r,['p','p','n','b','r']),'b');
    const fen=g.fen().split(' ')[0]+' w - -';
    const gb=new Chess(fen.replace(' w ',' b ')+' 0 1'); if(gb.in_check()) continue;
    const gw=new Chess(fen+' 0 1'); if(gw.in_check()||gw.game_over()) continue;
    const checks=gw.moves({verbose:true}).filter(m=>{ gw.move(m); const c=gw.in_check()&&!gw.in_checkmate(); gw.undo(); return c; });
    if(checks.length<1||checks.length>3) continue;
    return {id:'g-ch-'+i, gen:'check', fen, moves:[checks[0].from+checks[0].to+(checks[0].promotion||'')], rating:250+i*30, pre:false};
  }
  return null;
}
const genCache=new Map();
function genTopicItems(tp){
  if(genCache.has(tp.id)) return genCache.get(tp.id);
  const out=[];
  for(let i=1;i<=GEN_COUNT[tp.gen];i++){ const x=tp.gen==='stars'?genStars(tp.p,i):tp.gen==='see'?genSee(i):tp.gen==='save'?genSave(i):tp.gen==='mateplay'?genMatePlay(i%2?'krr':'kqr',Math.ceil(i/2)):genCheck(i); if(x) out.push(x); }
  genCache.set(tp.id,out); return out;
}

/* ---------- загрузка задач раздела ---------- */
const secCache=new Map();
function loadSection(sec){
  const s=CATALOG.find(x=>x.id===sec);
  if(secCache.has(sec)) return secCache.get(sec);
  const p=fetch('/puzzles/'+sec+'.json').then(r=>{ if(!r.ok) throw new Error('http '+r.status); return r.json(); }).then(js=>{
    const topics=Object.create(null);
    for(const tp of s.topics){
      if(tp.gen) continue;
      const raw=(js&&js.topics&&Array.isArray(js.topics[tp.id]))?js.topics[tp.id]:[];
      topics[tp.id]=raw.filter(x=>Array.isArray(x)&&PZ_ID.test(x[0])&&typeof x[1]==='string'&&typeof x[2]==='string'&&Number.isInteger(x[3]))
        .map(x=>({id:x[0], fen:x[1], moves:x[2].split(' '), rating:x[3], pre:true}));
    }
    // тяжёлые генераторы (размены, спаси фигуру, мат тяжёлыми) — по первому обращению к теме, а не при открытии раздела
    for(const tp of s.topics) if(tp.gen){
      if(LAZY_GEN.has(tp.gen)){ let v=null; Object.defineProperty(topics,tp.id,{enumerable:true,configurable:true,get(){ if(!v) v=genTopicItems(tp); return v; }}); }
      else topics[tp.id]=tp.gen==='course'?courseAll(topics):genTopicItems(tp);
    }
    return topics;
  }).catch(e=>{ secCache.delete(sec); throw e; });
  secCache.set(sec,p); return p;
}
function findTopic(sec,tid){ const s=CATALOG.find(x=>x.id===sec); return s&&s.topics.find(x=>x.id===tid); }

/* ---------- рейтинг ученика (упрощённое Эло) и работа над ошибками ---------- */
const REVIEW_DAYS=[1,3,7];
function addDays(n){ const d=new Date(); d.setDate(d.getDate()+n); return dayKey(d); }
function pzStatus(id){ return own(S.pz,id)?S.pz[id]:0; }
function rateResult(pzRating,clean){
  const n=S.pzCount; const K=n<20?40:n<100?28:20;
  const e=1/(1+Math.pow(10,(pzRating-S.prating)/400));
  S.prating=Math.round(Math.min(3200,Math.max(100,S.prating+K*((clean?1:0)-e)))); S.pzCount++;
}
/* итог задачи: 1 — решена с первого раза, 2 — с ошибкой или подсказкой, 3 — не решена */
function recordPuzzle(item,sec,tid,status){
  const first=!pzStatus(item.id);
  if(first&&!item.gen) rateResult(item.rating,status===1);
  const prev=pzStatus(item.id);
  S.pz[item.id]=!prev?status:prev===1?1:prev===2?2:(status===3?3:2);
  const keys=Object.keys(S.pz); if(keys.length>6000) delete S.pz[keys[0]];
  const rv=S.review.find(x=>x.id===item.id);
  if(status===1){ if(rv){ rv.step++; if(rv.step>=REVIEW_DAYS.length) S.review=S.review.filter(x=>x!==rv); else rv.due=addDays(REVIEW_DAYS[rv.step]); } }
  else if(!item.gen&&sec){ if(rv){ rv.step=0; rv.due=addDays(1); } else { S.review.push({id:item.id, s:sec, tp:tid, due:addDays(1), step:0}); if(S.review.length>300) S.review.shift(); } }
  if(item.gen!=='tap'&&item.gen!=='quiz'){ recAcc('cat',status===1); logDone('cat'); }   // «найди поле» и «мат/пат» — не задачи
}
const reviewDue = () => S.review.filter(x=>x.due<=today());

/* ---------- описание позиции словами ---------- */
function sideName(c){ return c==='w'?t('Белые'):t('Чёрные'); }
function uciMove(g,u){ return g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined}); }
function viewSeg(id,cur){ return `<div class="seg" id="${id}">${PZ_VIEWS.map(([k,x])=>`<button data-v="${k}" title="${t(PZ_VIEW_HINTS[k])}" class="${cur===k?'on':''}">${t(x)}</button>`).join('')}</div>`; }

/* ============================== экран каталога ============================== */
let catSec='basics', catElo=-1;
function catalogScreen(sec){
  if(sec) catSec=sec;
  const s=CATALOG.find(x=>x.id===catSec)||CATALOG[0];
  const due=reviewDue().length;
  screen(`<div class="col catw">${topBar(t('Задачи по темам'),`<span class="pill" title="${t('Твой рейтинг в задачах')}">★ ${S.prating}</span>`)}
    <div class="tabs" role="tablist">${CATALOG.map(x=>`<button role="tab" aria-selected="${x.id===s.id}" class="tab${x.id===s.id?' on':''}" data-s="${x.id}">${t(x.title)}</button>`).join('')}</div>
    <div class="row wrap qrow"><button class="btn sm" id="storm">${ico('bolt')} ${t('Штурм')}</button><button class="btn sm" id="daily">${ico('cal')} ${t('Задача дня')}</button><button class="btn sm${due?' primary':''}" id="rev">${ico('loop')} ${t('Ошибки')}${due?` · ${due}`:''}</button></div>
    <div class="chips" id="elo"></div>
    <div id="cards" class="cards"><div class="card empty">${t('Загружаю задачи…')}</div></div></div>`,'wide');
  bindBack();
  $$('.tab').forEach(b=>{ b.onclick=()=>{ catElo=-1; catalogScreen(b.dataset.s); }; });
  on('storm','click',stormSetup); on('daily','click',dailyPuzzle); on('rev','click',reviewScreen);
  loadSection(s.id).then(topics=>{
    if(!$('#cards')||catSec!==s.id) return;
    const counts=ELO.map((_,i)=>s.topics.filter(tp=>topicList(tp,topics).some(x=>eloOf(x.rating)===i)).length);
    const myB=eloOf(S.prating);
    $('#elo').innerHTML=`<button class="chip${catElo<0?' on':''}" data-e="-1">${t('Все уровни')}</button>`+ELO.map((_,i)=>counts[i]?`<button class="chip${catElo===i?' on':''}" data-e="${i}">${eloLabel(i)}${i===myB?' ★':''} <i>${counts[i]}</i></button>`:'').join('');
    $$('#elo .chip').forEach(b=>{ b.onclick=()=>{ catElo=+b.dataset.e; catalogScreen(); }; });
    const cards=s.topics.map(tp=>{
      let items=topicList(tp,topics); if(catElo>=0) items=items.filter(x=>eloOf(x.rating)===catElo);
      if(!items.length) return '';
      const done=items.filter(x=>pzStatus(x.id)===1||pzStatus(x.id)===2).length, pct=Math.round(done*100/items.length);
      const lo=eloOf(items[0].rating), hi=eloOf(items[items.length-1].rating);
      const range=tp.gen?t('для новичков'):lo===hi?eloLabel(lo):`${ELO[lo][0]}–${ELO[hi][1]>=9999?ELO[hi][0]+'+':ELO[hi][1]}`;
      return `<button class="card tcard" data-t="${tp.id}">${items[0].fen?miniBoard(items[0].fen):topicIcon(tp.p)}<div class="tb"><div class="tt">${t(tp.title)}</div><div class="meta"><span>${items.length} ${pl(items.length,'задача|задачи|задач')} · ${range}</span><div class="spacer"></div><div class="pbar"><i style="width:${pct}%"></i></div><span>${pct}%</span></div></div></button>`;
    }).join('');
    $('#cards').innerHTML=cards||`<div class="card empty">${t('На этом уровне задач нет — выбери другой.')}</div>`;
    $$('.tcard').forEach(b=>{ b.onclick=()=>{ if(b.dataset.t==='rules'){ courseFromSchool=false; courseScreen(); } else topicScreen(s.id,b.dataset.t); }; });
  }).catch(()=>{ if($('#cards')) $('#cards').innerHTML=`<div class="card empty">${t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')}<button class="btn primary wide" id="retry" style="margin-top:10px">${t('Ещё раз')}</button></div>`; on('retry','click',()=>catalogScreen()); });
}

function topicScreen(sec,tid){
  const tp=findTopic(sec,tid); if(!tp){ catalogScreen(); return; }
  screen(`<div class="col catw">${topBar(t(tp.title))}<p class="muted">${t(tp.desc)}</p><div id="tl"><div class="card empty">${t('Загружаю задачи…')}</div></div></div>`,'wide');
  bindBack(()=>catalogScreen(sec));
  loadSection(sec).then(topics=>new Promise(r=>setTimeout(()=>r(topics),LAZY_GEN.has(tp.gen)?30:0))).then(topics=>{
    if(!$('#tl')) return;
    let items=topics[tid]; if(catElo>=0&&!tp.gen) items=items.filter(x=>eloOf(x.rating)===catElo);
    const done=items.filter(x=>pzStatus(x.id)===1||pzStatus(x.id)===2).length;
    const firstOpen=Math.max(0,items.findIndex(x=>pzStatus(x.id)!==1&&pzStatus(x.id)!==2));
    const mark=id=>{ const st=pzStatus(id); return st===1?['ok','✓ '+t('Решена')]:st===2?['mid','✓ '+t('С ошибкой')]:st===3?['bad','✗ '+t('Не решена')]:['','—']; };
    $('#tl').innerHTML=`<div class="row wrap"><span class="pill">${catElo>=0&&!tp.gen?t('Эло')+' '+eloLabel(catElo)+' · ':''}${done}/${items.length}</span><div class="spacer"></div><button class="btn primary" id="go">${done?t('Продолжить'):t('Начать')}</button></div>
      <div class="tgrid">${items.map((x,i)=>{ const [c,l]=mark(x.id); return `<button class="tcell ${c}" data-i="${i}"><b>${i+1}</b><span>${l}</span>${x.gen?'':`<span class="muted">${x.rating}</span>`}</button>`; }).join('')}</div>`;
    on('go','click',()=>playList(items,firstOpen,{sec,tid}));
    $$('.tcell').forEach(b=>{ b.onclick=()=>playList(items,+b.dataset.i,{sec,tid}); });
  }).catch(()=>{ $('#tl').innerHTML=`<div class="card empty">${t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')}</div>`; });
}

/* проигрывание набора: задача i из списка, стрелки «предыдущая/следующая» */
function playList(items,i,ctx){
  const it=items[i]; if(!it){ (ctx.allDone&&!ctx.allDone())?ctx.back():ctx.done?ctx.done():ctx.back?ctx.back():topicScreen(ctx.sec,ctx.tid); return; }
  const nav={i, n:items.length, prev:i>0?()=>playList(items,i-1,ctx):null, next:()=>playList(items,i+1,ctx), back:()=>ctx.back?ctx.back():topicScreen(ctx.sec,ctx.tid)};
  if(it.gen==='stars') starsPlayer(it,ctx,nav); else if(it.gen==='mateplay') matePlayer(it,ctx,nav); else if(it.gen==='tap') tapPlayer(it,ctx,nav); else if(it.gen==='quiz') quizPlayer(it,ctx,nav); else puzzlePlayer(it,ctx,nav);
}

/* ============================== решатель задачи ============================== */
function puzzlePlayer(item,ctx,nav){
  const tp=ctx.lesson?{title:ctx.lesson.title,desc:ctx.lesson.text}:ctx.sec?findTopic(ctx.sec,ctx.tid):null;
  const g=new Chess(item.fen+' 0 1');
  let view=ctx.view||S.settings.pzView, idx=0, me='w', flip=false, errors=0, hints=0, peeks=0, done=false, sel=null, busy=true, lastMv=null, arrow=null;
  const goalCheck=item.gen==='check';
  const GOAL_OK={escape:()=>true, castle:r=>/[kq]/.test(r.flags), ep:r=>r.flags.includes('e'), promo:r=>!!r.promotion, pawncap:r=>r.piece==='p'&&!!r.captured,
    save:(r,gg)=>savedAfter(gg), nomate:(r,gg)=>!hasMateIn1(gg)};
  const GOAL_TEXT={escape:'Король под шахом. Сделай ход, который спасает от шаха.', castle:'Сделай рокировку.', ep:'Возьми пешку на проходе.', promo:'Проведи пешку в ферзи.', pawncap:'Возьми фигуру пешкой.', mate:'Поставь мат в один ход.', save:'Фигура под боем. Спаси её — и ничего не оставь под ударом.', nomate:'Соперник грозит матом в один ход. Защитись.'};
  window.__vs.pp={item, idx:()=>idx, busy:()=>busy, done:()=>done};
  const title=tp?t(tp.title):ctx.title||t('Задача');
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="muted small" id="ptm" role="timer" style="margin-right:8px">0:00</span><span class="pill" id="pzinfo"></span></div>
    <div class="gwrap"><div class="gleft"><div id="pv0"></div>
      <div class="row pznav">${nav.prev?`<button class="btn sm" id="prv" aria-label="${t('Предыдущая задача')}">←</button>`:''}<span class="muted small">${title} · ${t('задача {i} из {n}',{i:nav.i+1,n:nav.n})}</span><div class="spacer"></div><button class="btn sm" id="flip" title="${t('Повернуть доску')}" aria-label="${t('Повернуть доску')}">${ico('flip')}</button><button class="btn sm" id="gear" title="${t('Настройки доски')}" aria-label="${t('Настройки доски')}">${ico('gear')}</button><button class="btn sm" id="nxt" aria-label="${t('Следующая задача')}">→</button></div></div>
    <div class="gright">
      <div class="card coach"><div class="muted small">${t('Комментарий к ходу')}</div><div id="coach"></div></div>
      ${viewSeg('pvs',view)}
      <div class="status" id="status" aria-live="polite"></div>
      <div id="mi">${moveInputHTML()}</div>
      <div class="iconbar tools"><button class="btn" id="hint" title="${t('Подсказка')}" aria-label="${t('Подсказка')}">${ico('bulb')}</button><button class="btn" id="rep" title="${t('Прочитать позицию')}" aria-label="${t('Прочитать позицию')}">${ico('ear')}</button><button class="btn" id="peek" title="${t('Подсмотреть (3 с)')}" aria-label="${t('Подсмотреть (3 с)')}">${ico('eye')}</button><button class="btn" id="rst" title="${t('Начать заново')}" aria-label="${t('Начать заново')}">${ico('reset')}</button></div>
      <button class="linkbtn" id="sol">${t('Показать решение')}</button>
      <div id="after"></div></div></div>`,'wide');
  on('back','click',nav.back); on('nxt','click',nav.next); if(nav.prev) on('prv','click',nav.prev);
  const t0=Date.now(); every(()=>{ if(!done){ const n=Math.floor((Date.now()-t0)/1000); $('#ptm').textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0'); } },1000);
  const setStatus=x=>{ $('#status').textContent=x; };
  const coach=x=>{ $('#coach').textContent=x; };
  function info(){ $('#pzinfo').textContent=`${item.gen?'':'★ '+item.rating+' · '}✗ ${errors}${hints?' · 💡 '+hints:''}${view!=='full'&&peeks?' · 👁 '+peeks:''}`; }
  function lastText(){ return lastMv?t('Последний ход: {m}',{m:(lastMv.color==='w'?'':'… ')+nota(lastMv.san)}):''; }
  function render(){
    const hl={}; if(lastMv){ hl[lastMv.from]='last'; hl[lastMv.to]='last'; }
    if(sel){ hl[sel]='hl'; if(view==='full'&&S.settings.dots) g.moves({square:sel,verbose:true}).forEach(m=>{ hl[m.to]=(hl[m.to]?hl[m.to]+' ':'')+'dot'; }); }
    let v='';
    if(view==='full'||view==='empty') v=boardHTML({get:getterFromGame(g),pieces:view==='full',flip,hl,click:!done,id:'pzb',arrows:arrow});
    else if(view==='list') v=`<div class="card plist"><div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div></div>`;
    else v=`<div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Позиция — кнопкой «Прочитать позицию».')}</div>`;
    if(view!=='full') v+=`<div class="lastmove small" aria-live="polite">${esc(lastText())}</div>`;
    $('#pv0').innerHTML=v; info(); const mi=$('#mi'); if(mi) mi.classList.toggle('nokp',view==='full');
    const b=$('#pzb'); if(b&&!done) b.querySelectorAll('.sq').forEach(el=>{ el.onclick=()=>tap(el.dataset.sq); });
  }
  function readOut(){ speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+(lastMv?tv('Последний ход: ')+sanSpeechIn(VL,lastMv.san)+'. ':'')+(me==='w'?tv('Ход белых.'):tv('Ход чёрных.')),true); }
  function task(){ return goalCheck?t('Объяви шах одним ходом.'):GOAL_TEXT[item.goal]?t(GOAL_TEXT[item.goal]):tp?t(tp.desc):t('Найди лучший ход.'); }
  function tap(s){
    if(done||busy) return;
    const p=g.get(s);
    if(sel&&sel!==s){
      const cands=g.moves({verbose:true}).filter(m=>m.from===sel&&m.to===s);
      if(cands.length){ const exp=item.moves[idx]||''; const pr=cands.length>1?((exp.slice(0,4)===sel+s&&exp[4])||'q'):cands[0].promotion; try_({from:sel,to:s,promotion:pr}); return; }
      if(p&&p.color===me){ sel=s; render(); return; }
      sel=null; render(); if(view==='empty') setStatus(t('Отсюда так не пойти. Выбери поле фигуры ещё раз.')); return;
    }
    if(p&&p.color===me){ sel=s; render(); }
    else if(view==='empty'&&!p){ setStatus(t('На {s} нет твоей фигуры.',{s})); }
  }
  function try_(mv){
    if(done||busy) return;
    sel=null; arrow=null;
    const res=g.move({from:mv.from,to:mv.to,promotion:mv.promotion||'q'});
    if(!res){ errors++; setStatus(t('Такого хода нет')); render(); return; }
    const uci=res.from+res.to+(res.promotion||'');
    const exp=item.moves[idx];
    const last=idx>=item.moves.length-1;
    const ok=goalCheck?g.in_check():GOAL_OK[item.goal]?GOAL_OK[item.goal](res,g):(uci===exp||(last&&g.in_checkmate()));
    if(!ok){
      g.undo(); errors++; render(); Sound.play('bad');
      try{navigator.vibrate&&navigator.vibrate(60)}catch(e){ /* нет вибро */ }
      setStatus(t('Ход {m} не лучший. Попробуй ещё.',{m:nota(res.san)})); speak(tv('Не лучший ход'));
      return;
    }
    lastMv=res; idx++; Sound.move(res); if(!item.gen) coach(nota(res.san)+' — '+explainMove(g,res));
    if(goalCheck||GOAL_OK[item.goal]||idx>=item.moves.length||g.in_checkmate()){ finish(true); return; }
    busy=true; render(); setStatus(t('Верно! Соперник отвечает…'));
    later(()=>{ const r=uciMove(g,item.moves[idx]); idx++; lastMv=r; busy=false; render(); Sound.move(r);
      if(idx>=item.moves.length){ finish(true); return; }
      setStatus(t('Соперник: {m}. Твой ход.',{m:nota(r.san)})); speak(sanSpeechIn(VL,r.san)); },550);
  }
  function finish(solved){
    done=true; busy=true; sel=null;
    const status=!solved?3:(errors||hints)?2:1;
    recordPuzzle(item,ctx.sec,ctx.tid,status);
    if(!solved){ while(idx<item.moves.length){ const r=uciMove(g,item.moves[idx]); if(!r) break; lastMv=r; idx++; } }
    if(view!=='full'){ view='full'; $$('#pvs button').forEach(x=>x.classList.toggle('on',x.dataset.v==='full')); }
    render();
    const sol=lineFrom(item);
    setStatus(solved?(status===1?t('Решено с первого раза!'):t('Решено.'))+(item.gen?'':' '+t('Рейтинг: {r}',{r:S.prating})):t('Решение: {m}',{m:sol}));
    speak(solved?tv('Верно! Задача решена.'):tv('Решение показано.')); tgHaptic(solved?'ok':'bad'); Sound.play(solved?'end':'bad'); if(status===1) confetti();
    if(solved&&S.settings.autonext) later(nav.next,1300);
    $('#mi').style.display='none'; $('.tools').style.display='none'; $('#sol').style.display='none';
    $('#after').innerHTML=`<div class="row" style="margin-top:10px"><button class="btn primary wide" id="nx2">${t('Следующая задача')}</button><button class="btn wide" id="bk2">${t('К списку')}</button></div><button class="btn sm wide" id="anl" style="margin-top:8px">${t('Открыть в анализе')}</button>${ctx.sec&&!item.gen?`<button class="linkbtn" id="shz">${t('Отправить задачу другу')}</button>`:''}`;
    on('nx2','click',nav.next); on('bk2','click',nav.back); on('anl','click',()=>analysisScreen({fen:item.fen+' 0 1',moves:g.history({verbose:true}),flip,fromStart:true,back:()=>puzzlePlayer(item,ctx,nav)}));
    on('shz','click',()=>shareLink(t('Реши задачу вслепую — сможешь?'),'?open=pz.'+ctx.sec+'.'+ctx.tid+'.'+item.id));
  }
  function lineFrom(it){ const gg=new Chess(it.fen+' 0 1'); const out=[]; it.moves.forEach((u,k)=>{ const r=uciMove(gg,u); if(r&&!(it.pre&&k===0)) out.push(nota(r.san)); }); return out.join(' '); }
  bindMoveInput({ g:()=>g, canMove:()=>!done&&!busy, setStatus, onError:x=>{ errors++; info(); setStatus(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:x})); speak(tv('Такого хода нет')); }, onMove:mv=>try_(mv) });
  $$('#pvs button').forEach(b=>{ b.onclick=()=>{ if(done) return; view=b.dataset.v; S.settings.pzView=view; save(); $$('#pvs button').forEach(x=>x.classList.toggle('on',x===b)); render(); if(view==='blind') readOut(); }; });
  on('flip','click',()=>{ flip=!flip; render(); }); on('gear','click',e=>boardMenu(e.currentTarget,render,'solve'));
  on('rep','click',readOut);
  on('peek','click',()=>{ if(done) return; peeks++; info(); const ov=overlay(`<div class="muted">${t('Подсмотр')} · ${peeks}</div>${boardHTML({get:getterFromGame(g),flip})}<div class="muted small">${t('Запоминай, через 3 секунды скроется')}</div>`); setTimeout(()=>ov.remove(),3000); ov.onclick=()=>ov.remove(); });
  on('hint','click',()=>{
    if(done||busy) return; hints++; info();
    const u=item.moves[idx]; const p=g.get(u.slice(0,2));
    if(goalCheck||hints===1){ const nm=p?cap(pname(p.type)):''; setStatus(t('Подсказка: ходит {p} с {s}.',{p:nm,s:u.slice(0,2)})); speak(tv('Подсказка: ')+(p?PNAME[VL][p.type]:'')+' '+sqSpeech(u.slice(0,2))); if(view==='full'){ sel=u.slice(0,2); render(); } }
    else { const gg=new Chess(g.fen()); const r=uciMove(gg,u); setStatus(t('Подсказка: {m}',{m:r?nota(r.san):u})); if(view==='full'){ sel=null; arrow=[[u.slice(0,2),u.slice(2,4),'hint']]; render(); } }
  });
  on('rst','click',()=>puzzlePlayer(item,ctx,nav));
  on('sol','click',()=>{ if(!done) finish(false); });
  if(item.pre){
    me=g.turn()==='w'?'b':'w'; flip=me==='b';
    render(); coach(task()); setStatus(t('Смотри ход соперника…'));
    later(()=>{ const r=uciMove(g,item.moves[0]); idx=1; lastMv=r; busy=false; render();
      setStatus(`${sideName(me)} ${t('ходят')}. ${r?t('Соперник сыграл {m}.',{m:nota(r.san)}):''}`);
      if(view==='blind'||view==='list'){ if(view==='blind') readOut(); else if(S.settings.voice) speak(tv('Соперник сыграл ')+sanSpeechIn(VL,r.san)); } },view==='full'?700:250);
  } else {
    me=g.turn(); flip=me==='b'; busy=false; render(); coach(task()); setStatus(`${sideName(me)} ${t('ходят')}.`);
    if(view==='blind') later(readOut,250);
  }
}

/* ============================== «Собери звёзды» ============================== */
function starsPlayer(item,ctx,nav){
  const left=new Set(item.stars); let at=item.start, used=0, errors=0, done=false, view=S.settings.pzView, path=[item.start];
  const tp=ctx.lesson?{title:ctx.lesson.title,desc:ctx.lesson.text}:findTopic(ctx.sec,ctx.tid);
  const pnm=()=>cap(pname(item.p));
  window.__vs.sp={item, done:()=>done};
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="pill" id="si"></span></div>
    <div class="gwrap"><div class="gleft"><div id="sv"></div>
      <div class="row pznav">${nav.prev?`<button class="btn sm" id="prv" aria-label="${t('Предыдущая задача')}">←</button>`:''}<span class="muted small">${t(tp.title)} · ${t('задача {i} из {n}',{i:nav.i+1,n:nav.n})}</span><div class="spacer"></div><button class="btn sm" id="nxt" aria-label="${t('Следующая задача')}">→</button></div></div>
    <div class="gright">
      <div class="card coach"><div class="muted small">${t('Комментарий к ходу')}</div><div>${item.p==='r'&&!ctx.lesson?t(tp.desc):t('Собери все звёзды за наименьшее число ходов.')+' '+t(tp.desc)}</div></div>
      ${viewSeg('svs',view)}
      <div class="status" id="status" aria-live="polite"></div>
      <div id="sqin" class="inputrow"><input id="sinp" placeholder="${t('Поле, например d5 или «дэ пять»')}" aria-label="${t('Поле')}" autocomplete="off" maxlength="30"><button class="btn primary" id="sgo">${t('Ход')}</button></div>
      <div class="iconbar"><button class="btn" id="srep" title="${t('Прочитать позицию')}" aria-label="${t('Прочитать позицию')}">${ico('ear')}</button><button class="btn" id="srst" title="${t('Начать заново')}" aria-label="${t('Начать заново')}">${ico('reset')}</button></div>
      <div id="after"></div></div></div>`,'wide');
  on('back','click',nav.back); on('nxt','click',nav.next); if(nav.prev) on('prv','click',nav.prev);
  const setStatus=x=>{ $('#status').textContent=x; };
  function info(){ $('#si').textContent=`★ ${item.stars.length-left.size}/${item.stars.length} · ${t('осталось ходов: {n}',{n:item.limit-used})}`; }
  function say(){ speak(`${PNAME[VL][item.p]} ${sqSpeech(at)}. `+tv('Звёзды: ')+[...left].map(sqSpeech).join(', ')+'. '+tv('Ходов осталось: ')+(item.limit-used),true); }
  function render(){
    let v='';
    if(view==='full'||view==='empty'){
      const hl={}; for(const s of left) hl[s]='star'; if(view==='full') hl[at]=(hl[at]?hl[at]+' ':'')+'hl';
      v=boardHTML({get:s=>view==='full'&&s===at?{type:item.p,color:'w'}:null,pieces:true,hl,click:!done,id:'sb'});
    } else if(view==='list') v=`<div class="card plist"><div><span class="muted">${pnm()}:</span> <b>${at}</b></div><div><span class="muted">${t('Звёзды')}:</span> <b>${[...left].join(', ')||'—'}</b></div></div>`;
    else v=`<div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Позиция — кнопкой «Прочитать позицию».')}</div>`;
    if(view==='empty') v+=`<p class="muted small center">${t('{p} на {s}. Звёзды отмечены — фигуру держи в голове.',{p:pnm(),s:at})}</p>`;
    $('#sv').innerHTML=v; info();
    const b=$('#sb'); if(b&&!done) b.querySelectorAll('.sq').forEach(el=>{ el.onclick=()=>step(el.dataset.sq); });
  }
  function step(s){
    if(done) return;
    if(s===at) return;
    if(!pieceSteps(item.p,at).includes(s)){ errors++; setStatus(t('{p} с {a} на {b} так не ходит.',{p:pnm(),a:at,b:s})); speak(tv('Так не ходит')); info(); return; }
    at=s; used++; path.push(s);
    if(left.delete(s)) speak(tv('Звезда!'));
    if(!left.size){ finish(true); return; }
    if(used>=item.limit){ finish(false); return; }
    setStatus(t('{p} на {s}. Осталось звёзд: {n}.',{p:pnm(),s,n:left.size})); render();
    if(view==='blind') say();
  }
  function finish(ok){
    done=true; recordPuzzle(item,ctx.sec,ctx.tid,ok?(errors?2:1):3); render();
    setStatus(ok?t('Все звёзды собраны за {n} {w}!',{n:used,w:pl(used,'ход|хода|ходов')}):t('Ходы закончились. Попробуй другой маршрут.'));
    speak(ok?tv('Все звёзды собраны!'):tv('Ходы закончились.'));
    $('#sqin').style.display='none';
    $('#after').innerHTML=`<p class="muted small">${t('Твой путь')}: ${path.join(' → ')}</p><div class="row" style="margin-top:10px">${ok?`<button class="btn primary wide" id="nx2">${t('Следующая задача')}</button>`:`<button class="btn primary wide" id="rt2">${t('Ещё раз')}</button>`}<button class="btn wide" id="bk2">${t('К списку')}</button></div>`;
    on('nx2','click',nav.next); on('rt2','click',()=>starsPlayer(item,ctx,nav)); on('bk2','click',nav.back);
  }
  const submit=raw=>{ const x=(parseSpoken(raw)||normalizeTyped(raw)||'').match(/[a-h][1-8]/g); $('#sinp').value=''; if(!x){ setStatus(t('Назови поле, например d5')); return; } step(x[x.length-1]); };
  on('sgo','click',()=>submit($('#sinp').value)); $('#sinp').addEventListener('keydown',e=>{ if(e.key==='Enter') submit(e.target.value); });
  $$('#svs button').forEach(b=>{ b.onclick=()=>{ view=b.dataset.v; S.settings.pzView=view; save(); $$('#svs button').forEach(x=>x.classList.toggle('on',x===b)); render(); if(view==='blind') say(); }; });
  on('srep','click',say); on('srst','click',()=>starsPlayer(item,ctx,nav));
  render(); setStatus(t('{p} на {s}. Звёзд: {n}, ходов: {m}.',{p:pnm(),s:at,n:left.size,m:item.limit}));
  if(view==='blind'||view==='list') later(say,250);
}

/* ============================== задача дня и работа над ошибками ============================== */
function dailyPuzzle(){
  loadSection('tactics').then(topics=>{
    const all=[].concat(...Object.values(topics)); const b=eloOf(S.prating);
    const pool=all.filter(x=>Math.abs(eloOf(x.rating)-b)<=1).sort((a,c)=>a.id<c.id?-1:1);
    const r=seeded('day-'+today()+'-'+b); const it=sPick(r,pool.length?pool:all);
    playList([it],0,{sec:'tactics',tid:Object.keys(topics).find(k=>topics[k].includes(it)),title:t('Задача дня'),back:()=>catalogScreen()});
  }).catch(()=>toast(t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')));
}
function reviewScreen(){
  const due=reviewDue();
  screen(`<div class="col">${topBar(t('Работа над ошибками'))}<p class="muted">${t('Задачи, где ты ошибся, возвращаются через 1, 3 и 7 дней. Решишь трижды подряд — задача уходит из списка.')}</p>
    <div class="stats"><div class="stat"><b>${due.length}</b><span>${t('на сегодня')}</span></div><div class="stat"><b>${S.review.length}</b><span>${t('всего в работе')}</span></div><div class="stat"><b>${S.prating}</b><span>${t('рейтинг')}</span></div></div>
    <div id="rl">${due.length?`<button class="btn primary wide" id="rgo">${t('Решать ({n})',{n:due.length})}</button>`:`<div class="card empty">${S.review.length?t('На сегодня всё повторено. Следующие задачи вернутся позже.'):t('Ошибок пока нет. Решай задачи по темам — здесь появятся те, что не получились.')}</div>`}</div></div>`);
  bindBack(()=>catalogScreen());
  on('rgo','click',()=>{
    const secs=[...new Set(due.map(x=>x.s))];
    Promise.all(secs.map(s=>loadSection(s).then(tp=>[s,tp]))).then(list=>{
      const m=new Map(list); const items=[];
      for(const r of due){ const tps=m.get(r.s); const it=tps&&tps[r.tp]&&tps[r.tp].find(x=>x.id===r.id); if(it) items.push([it,r]); else S.review=S.review.filter(x=>x!==r); }
      save();
      const play=i=>{ if(i>=items.length){ reviewScreen(); return; } const [it,r]=items[i];
        puzzlePlayer(it,{sec:r.s,tid:r.tp,review:true},{i,n:items.length,prev:i>0?()=>play(i-1):null,next:()=>play(i+1),back:reviewScreen}); };
      play(0);
    }).catch(()=>toast(t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')));
  });
}

/* ============================== штурм: задачи на скорость ============================== */
function stormSetup(){
  const st=S.settings;
  screen(`<div class="col">${topBar(t('Штурм'))}<p class="muted">${t('Решай задачи на скорость. С каждой решённой задачи сложность растёт. До 5 ошибок — потом штурм заканчивается. 5 верных подряд — +5 секунд.')}</p>
    <h3>${t('Время')}</h3><div class="seg" id="sm">${STORM_MODES.map(([k,x])=>`<button data-k="${k}" class="${st.stormMin===k?'on':''}">${t(x)}</button>`).join('')}</div>
    <label class="sw" style="margin-top:8px">${t('Слепой штурм: только список фигур')}<input type="checkbox" id="sbl" ${st.stormBlind?'checked':''}></label>
    <div class="stats">${STORM_MODES.map(([k,x])=>`<div class="stat"><b>${S.storm['b'+k]||0}</b><span>${t('рекорд')} · ${t(x)}</span></div>`).join('')}</div>
    <button class="btn primary wide" id="sgo">${t('Начать штурм')}</button></div>`);
  bindBack(()=>catalogScreen());
  $$('#sm button').forEach(b=>{ b.onclick=()=>{ st.stormMin=+b.dataset.k; save(); $$('#sm button').forEach(x=>x.classList.toggle('on',x===b)); }; });
  on('sbl','change',e=>{ st.stormBlind=e.target.checked; save(); });
  on('sgo','click',()=>{ $('#sgo').disabled=true; Promise.all([loadSection('tactics'),loadSection('mate')]).then(([a,b])=>{
    const pool=[].concat(...Object.values(a),...Object.values(b)).filter(x=>x.pre&&x.moves.length<=6);
    stormRun(pool); }).catch(()=>{ toast(t('Не удалось загрузить задачи. Проверь интернет и открой раздел ещё раз.')); stormSetup(); }); });
}
function stormRun(pool){
  const mins=S.settings.stormMin, blind=S.settings.stormBlind;
  let target=Math.max(500,S.prating-350), score=0, errors=0, combo=0, bestCombo=0, timeLeft=mins*60, over=false, g=null, item=null, idx=0, me='w', busy=false, sel=null, lastMv=null;
  const seen=new Set();
  screen(`<div class="top"><button class="back" id="back">← ${t('Выйти')}</button><div class="spacer"></div><span class="pill" id="stt"></span></div>
    <div class="gwrap"><div class="gleft"><div class="row storm-hud"><b id="ssc">0</b><span class="muted small">${t('решено')}</span><div class="spacer"></div><span id="scb" class="pill"></span><span id="sev" class="pill"></span></div><div id="sv"></div></div>
    <div class="gright"><div class="status" id="status" aria-live="polite"></div>${moveInputHTML()}<div class="iconbar"><button class="btn" id="rep" title="${t('Прочитать позицию')}" aria-label="${t('Прочитать позицию')}">${ico('ear')}</button></div><button class="linkbtn" id="skp">${t('Пропустить (ошибка)')}</button></div></div>`,'wide');
  on('back','click',()=>{ if(!over&&score) end(); else stormSetup(); });
  const setStatus=x=>{ $('#status').textContent=x; };
  function hud(){ $('#ssc').textContent=score; $('#scb').textContent=`🔥 ${combo}`; $('#sev').textContent='✗ '+errors+'/5';
    $('#stt').textContent=mins?`${Math.floor(Math.max(0,timeLeft)/60)}:${String(Math.max(0,timeLeft)%60).padStart(2,'0')}`:t('без лимита'); }
  function render(){
    let v='';
    if(blind) v=`<div class="card plist"><div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div></div><div class="lastmove small">${lastMv?esc(t('Последний ход: {m}',{m:nota(lastMv.san)})):''}</div>`;
    else { const hl={}; if(lastMv){ hl[lastMv.from]='last'; hl[lastMv.to]='last'; } if(sel){ hl[sel]='hl'; g.moves({square:sel,verbose:true}).forEach(m=>{ hl[m.to]=(hl[m.to]?hl[m.to]+' ':'')+'dot'; }); }
      v=boardHTML({get:getterFromGame(g),flip:me==='b',hl,click:true,id:'stb'}); }
    $('#sv').innerHTML=v; hud();
    const b=$('#stb'); if(b) b.querySelectorAll('.sq').forEach(el=>{ el.onclick=()=>tap(el.dataset.sq); });
  }
  function next(){
    if(over) return;
    let cand=pool.filter(x=>!seen.has(x.id)&&Math.abs(x.rating-target)<=120);
    if(!cand.length) cand=pool.filter(x=>!seen.has(x.id));
    if(!cand.length){ end(); return; }
    item=pick(cand); seen.add(item.id); g=new Chess(item.fen+' 0 1'); lastMv=uciMove(g,item.moves[0]); idx=1; me=g.turn(); sel=null; busy=false;
    window.__vs.storm={item,idx:()=>idx};
    render(); setStatus(`${sideName(me)} ${t('ходят')}.`);
    if(blind) speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+tv('Последний ход: ')+sanSpeechIn(VL,lastMv.san),true);
  }
  function miss(){ errors++; combo=0; hud(); buzz('bad'); try{navigator.vibrate&&navigator.vibrate(60)}catch(e){ /* нет вибро */ } if(errors>=5){ end(); return; } setStatus(t('Ошибка. Следующая задача.')); later(next,500); busy=true; }
  function tap(s){ if(busy||over) return; const p=g.get(s);
    if(sel&&sel!==s){ const c=g.moves({verbose:true}).filter(m=>m.from===sel&&m.to===s); if(c.length){ const e=item.moves[idx]; try_({from:sel,to:s,promotion:c.length>1?((e.slice(0,4)===sel+s&&e[4])||'q'):c[0].promotion}); return; } }
    sel=p&&p.color===me?s:null; render(); }
  function try_(mv){
    if(busy||over) return; sel=null;
    const r=g.move({from:mv.from,to:mv.to,promotion:mv.promotion||'q'}); if(!r){ setStatus(t('Такого хода нет')); return; }
    const u=r.from+r.to+(r.promotion||''); const e=item.moves[idx]; const last=idx>=item.moves.length-1;
    if(!(u===e||(last&&g.in_checkmate()))){ g.undo(); miss(); return; }
    lastMv=r; idx++;
    if(idx>=item.moves.length||g.in_checkmate()){ buzz('ok'); score++; combo++; bestCombo=Math.max(bestCombo,combo); target+=45; if(mins&&combo%5===0){ timeLeft+=5; toast('+5 '+t('сек')); } hud(); busy=true; later(next,250); return; }
    Sound.move(r); busy=true; render(); later(()=>{ lastMv=uciMove(g,item.moves[idx]); idx++; busy=false; render(); Sound.move(lastMv); if(blind) speak(sanSpeechIn(VL,lastMv.san)); },300);
  }
  function end(){
    if(over) return; over=true;
    const k='b'+mins; const rec=score>(S.storm[k]||0); if(rec) S.storm[k]=score;
    recAcc('storm',score>0); logDone('storm'); save();
    screen(`<div class="col">${topBar(t('Штурм окончен'))}<div class="big">${score}</div><p class="center">${pl(score,'задача решена|задачи решены|задач решено')}${rec?' · 🏆 '+t('новый рекорд!'):''}</p>
      <div class="stats"><div class="stat"><b>${bestCombo}</b><span>${t('лучшая серия')}</span></div><div class="stat"><b>${errors}</b><span>${t('ошибок')}</span></div><div class="stat"><b>${S.storm[k]||0}</b><span>${t('рекорд')}</span></div></div>
      <div class="row"><button class="btn primary wide" id="again">${t('Ещё раз')}</button><button class="btn wide" id="sh">${t('Поделиться')}</button></div></div>`);
    bindBack(()=>catalogScreen()); on('again','click',stormSetup);
    on('sh','click',()=>share(t('Штурм в «Вслепую»: {n} задач за {m}.',{n:score,m:t(STORM_MODES.find(x=>x[0]===mins)[1])})));
  }
  bindMoveInput({ g:()=>g, canMove:()=>!busy&&!over, setStatus, onError:()=>setStatus(t('Такого хода нет')), onMove:mv=>try_(mv) });
  on('rep','click',()=>speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'.',true));
  on('skp','click',()=>{ if(!busy&&!over) miss(); });
  if(mins) every(()=>{ if(over) return; timeLeft--; hud(); if(timeLeft<=0) end(); },1000);
  next();
}
