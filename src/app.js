'use strict';
/* ============================== базовое ============================== */
const FILES = 'abcdefgh';
const GLYPH = {k:'♚︎',q:'♛︎',r:'♜︎',b:'♝︎',n:'♞︎',p:'♟︎'};
const ALL_SQ = []; for(let r=0;r<8;r++) for(let f=0;f<8;f++) ALL_SQ.push(FILES[f]+(r+1));

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const app = $('#app');
const rnd = n => Math.floor(Math.random()*n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a=a.slice(); for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; };
const fOf = s => FILES.indexOf(s[0]);
const rOf = s => +s[1]-1;
const sqAt = (f,r) => (f>=0&&f<8&&r>=0&&r<8) ? FILES[f]+(r+1) : null;
const isLight = s => (fOf(s)+rOf(s))%2===1;
const kdist = (a,b) => Math.max(Math.abs(fOf(a)-fOf(b)),Math.abs(rOf(a)-rOf(b)));
const dayKey = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today = () => dayKey(new Date());
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);

/* ============================== состояние ============================== */
const DRILL_KEYS = ['coords','color','diag','knight','attack','memory','mental','puzzle','cat','storm'];
const DEFAULTS = {
  settings:{lang:'', voiceLang:'', voice:true, voiceDrills:false, voiceLocal:false, notation:'', pace:3000, rate:1.0, mode:'empty', level:3, color:'w', coordsShow:false, coordsFlip:false, pzKind:1, pzView:'full', stormMin:3, stormBlind:false},
  best:{}, levels:{memory:3, mental:4, puzzle:1, puzzle2:1}, days:[], log:{}, games:{played:0,won:0,drawn:0,lost:0,wonBy:{}},
  acc:{}, sq:{}, puzzles:{solved:0, tried:0}, m2seen:[], cur:null, seenIntro:false,
  prating:800, pzCount:0, pz:{}, review:[], storm:{}
};
const isObj = o => o && typeof o==='object' && !Array.isArray(o);
const isCount = v => Number.isInteger(v) && v>=0 && v<1e9;
/* приводит чужой/старый объект к схеме: лишнее отбрасывается, неверные типы — значения по умолчанию */
function sanitizeState(s){
  const st = JSON.parse(JSON.stringify(DEFAULTS));
  if(!isObj(s)) return st;
  if(isObj(s.settings)) for(const k of Object.keys(st.settings)) if(own(s.settings,k) && typeof s.settings[k]===typeof st.settings[k]) st.settings[k]=s.settings[k];
  if(!['','ru','en','uz'].includes(st.settings.lang)) st.settings.lang='';
  if(!['','ru','en'].includes(st.settings.voiceLang)) st.settings.voiceLang='';
  if(!['','ru','en'].includes(st.settings.notation)) st.settings.notation='';
  if(!['full','empty','list','blind'].includes(st.settings.mode)) st.settings.mode='empty';
  if(!['w','b','r'].includes(st.settings.color)) st.settings.color='w';
  if(!(Number.isInteger(st.settings.level)&&st.settings.level>=1&&st.settings.level<=8)) st.settings.level=3;
  if(![0,2000,3000,4000,6000].includes(st.settings.pace)) st.settings.pace=3000;
  if(![0.8,1,1.2,1.4].includes(st.settings.rate)) st.settings.rate=1;
  if(![1,2].includes(st.settings.pzKind)) st.settings.pzKind=1;
  if(!['full','empty','list','blind'].includes(st.settings.pzView)) st.settings.pzView='full';
  if(![0,3,5].includes(st.settings.stormMin)) st.settings.stormMin=3;
  if(Number.isInteger(s.prating)&&s.prating>=100&&s.prating<=3200) st.prating=s.prating;
  if(isCount(s.pzCount)) st.pzCount=s.pzCount;
  if(isObj(s.pz)) for(const [k,v] of Object.entries(s.pz).slice(-6000)) if(/^[A-Za-z0-9_-]{1,20}$/.test(k)&&[1,2,3].includes(v)) st.pz[k]=v;
  if(Array.isArray(s.review)) st.review=s.review.filter(r=>isObj(r)&&typeof r.id==='string'&&/^[A-Za-z0-9_-]{1,20}$/.test(r.id)&&typeof r.s==='string'&&/^[a-z]{1,12}$/.test(r.s)&&typeof r.tp==='string'&&/^[a-z0-9-]{1,16}$/.test(r.tp)&&typeof r.due==='string'&&/^\d{4}-\d\d-\d\d$/.test(r.due)&&[0,1,2].includes(r.step)).map(r=>({id:r.id,s:r.s,tp:r.tp,due:r.due,step:r.step})).slice(-300);
  if(isObj(s.storm)) for(const k of ['b0','b3','b5']) if(isCount(s.storm[k])) st.storm[k]=s.storm[k];
  if(isObj(s.best)) for(const k of DRILL_KEYS) if(isCount(s.best[k])) st.best[k]=s.best[k];
  if(isObj(s.levels)){
    if(isCount(s.levels.memory)) st.levels.memory=Math.min(20,Math.max(2,s.levels.memory));
    if(isCount(s.levels.mental)) st.levels.mental=Math.min(60,Math.max(2,s.levels.mental));
    if(isCount(s.levels.puzzle)) st.levels.puzzle=Math.min(8,Math.max(1,s.levels.puzzle));
    if(isCount(s.levels.puzzle2)) st.levels.puzzle2=Math.min(8,Math.max(1,s.levels.puzzle2));
  }
  if(isObj(s.games)) for(const k of ['played','won','drawn','lost']) if(isCount(s.games[k])) st.games[k]=s.games[k];
  if(isObj(s.games)&&isObj(s.games.wonBy)) for(const k of ['full','empty','list','blind']) if(isCount(s.games.wonBy[k])) st.games.wonBy[k]=s.games.wonBy[k];
  if(isObj(s.puzzles)) for(const k of ['solved','tried']) if(isCount(s.puzzles[k])) st.puzzles[k]=s.puzzles[k];
  if(Array.isArray(s.m2seen)) st.m2seen=[...new Set(s.m2seen.filter(i=>Number.isInteger(i)&&i>=0&&i<MATE2.length))].slice(-200);
  if(Array.isArray(s.days)) st.days=s.days.filter(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)).slice(-500);
  if(isObj(s.log)) for(const [d,v] of Object.entries(s.log)){
    if(!/^\d{4}-\d\d-\d\d$/.test(d)||!isObj(v)) continue;
    const o={}; for(const k of DRILL_KEYS.concat('game')) if(isCount(v[k])) o[k]=v[k];
    st.log[d]=o;
  }
  if(isObj(s.acc)) for(const k of DRILL_KEYS.concat('game')) if(Array.isArray(s.acc[k])&&s.acc[k].length===2&&s.acc[k].every(isCount)) st.acc[k]=s.acc[k].slice();
  if(isObj(s.sq)) for(const q of ALL_SQ) if(Array.isArray(s.sq[q])&&s.sq[q].length===2&&s.sq[q].every(isCount)) st.sq[q]=s.sq[q].slice();
  if(isObj(s.cur)&&Array.isArray(s.cur.sans)&&s.cur.sans.every(x=>typeof x==='string'&&x.length<10)&&['w','b'].includes(s.cur.me)&&Number.isInteger(s.cur.lvl)&&s.cur.lvl>=1&&s.cur.lvl<=8){
    st.cur={sans:s.cur.sans.slice(0,600), me:s.cur.me, lvl:s.cur.lvl, mode:['full','empty','list','blind'].includes(s.cur.mode)?s.cur.mode:'empty',
      peeks:isCount(s.cur.peeks)?s.cur.peeks:0, errors:isCount(s.cur.errors)?s.cur.errors:0, asked:isCount(s.cur.asked)?s.cur.asked:0, askedOk:isCount(s.cur.askedOk)?s.cur.askedOk:0};
  }
  st.seenIntro = s.seenIntro===true;
  return st;
}
function loadState(){ let s=null; try{ s=JSON.parse(localStorage.getItem('vslepuyu_v1')); }catch(e){ s=null; } return sanitizeState(s); }
let S = loadState();
function save(){ try{ localStorage.setItem('vslepuyu_v1', JSON.stringify(S)); }catch(e){ /* приватный режим: прогресс живёт до закрытия вкладки */ } }

/* ============================== язык ============================== */
const LANGS = [['ru','Русский'],['en','English'],['uz','Oʻzbekcha']];
function detectLang(){
  const fromLink=linkLang(); if(fromLink) return fromLink;
  const l=(TG.lang||(navigator.languages&&navigator.languages[0])||navigator.language||'ru').toLowerCase();
  if(l.startsWith('uz')) return 'uz';
  if(/^(ru|uk|be|kk|ky|tg|hy|az)/.test(l)) return 'ru';
  return 'en';
}
let LANG='ru', VL='ru';
function applyLang(){
  LANG = S.settings.lang || detectLang();
  VL = S.settings.voiceLang || (LANG==='en'?'en':'ru');
  document.documentElement.lang = LANG;
  document.title = t('Вслепую — тренажёр шахмат без доски');
}
function notation(){ return S.settings.notation || (LANG==='ru'?'ru':'en'); }
function tr(lang,s,v){
  const d=I18N[lang]; let r=(lang!=='ru'&&d&&own(d,s))?d[s]:s;
  if(v) r=r.replace(/\{(\w+)\}/g,(m,k)=>own(v,k)?String(v[k]):m);
  return r;
}
const t = (s,v) => tr(LANG,s,v);
const tv = (s,v) => tr(VL,s,v);
function pluralIn(lang,n,forms){
  const f=tr(lang,forms).split('|');
  if(lang==='ru'){ const a=Math.abs(n)%100, b=a%10; if(a>10&&a<20) return f[2]; if(b===1) return f[0]; if(b>=2&&b<=4) return f[1]; return f[2]; }
  if(lang==='en') return n===1?f[0]:(f[1]||f[0]);
  return f[0];
}
const pl = (n,forms) => pluralIn(LANG,n,forms);

const PNAME = {
  ru:{k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка'},
  en:{k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'},
  uz:{k:'shoh',q:'farzin',r:'ruh',b:'fil',n:'ot',p:'piyoda'},
};
const RU_ACC = {q:'ферзя',r:'ладью',b:'слона',n:'коня'};
const RU_FEM = {r:true,p:true};
function labelIn(lang,p){
  if(!p) return tr(lang,'пусто');
  const n=PNAME[lang][p.type];
  if(lang==='ru') return (p.color==='w'?(RU_FEM[p.type]?'белая ':'белый '):(RU_FEM[p.type]?'чёрная ':'чёрный '))+n;
  if(lang==='en') return (p.color==='w'?'white ':'black ')+n;
  return (p.color==='w'?'oq ':'qora ')+n;
}
const label = p => labelIn(LANG,p);
const pname = type => PNAME[LANG][type];
function cap(s){ return s.charAt(0).toUpperCase()+s.slice(1); }

/* ============================== анонимная статистика ============================== */
/* только тип события и случайный id устройства, без личных данных */
function hit(e){
  if(!/^https?:$/.test(location.protocol)) return;
  try{
    let u=localStorage.getItem('vslepuyu_uid'); const first=!localStorage.getItem('vslepuyu_uid_ok');
    if(!u){ const a=new Uint8Array(12); crypto.getRandomValues(a); u=Array.from(a,b=>b.toString(36).padStart(2,'0')).join(''); localStorage.setItem('vslepuyu_uid',u); }
    fetch('/api/hit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({e,u,first}),keepalive:true})
      .then(r=>{ if(r.ok&&first) localStorage.setItem('vslepuyu_uid_ok','1'); }).catch(()=>{});
  }catch(err){ /* статистика не важнее упражнения */ }
}
function logDone(key){
  hit(key);
  const d=today();
  if(!S.days.includes(d)){ S.days.push(d); if(S.days.length>500) S.days.shift(); }
  S.log[d] = S.log[d]||{}; S.log[d][key]=(S.log[d][key]||0)+1;
  const keys=Object.keys(S.log).sort(); while(keys.length>60){ delete S.log[keys.shift()]; }
  save();
}
function recAcc(key,ok){ const a=S.acc[key]||(S.acc[key]=[0,0]); a[ok?0:1]++; }
function recSq(s,ok){ const a=S.sq[s]||(S.sq[s]=[0,0]); a[ok?0:1]++; }
/* поля с ошибками выпадают чаще: вес 1 + 4 × доля ошибок */
function weightedSquare(){
  const w=ALL_SQ.map(s=>{ const a=S.sq[s]; return a?1+4*a[1]/(a[0]+a[1]):1; });
  let x=Math.random()*w.reduce((p,c)=>p+c,0);
  for(let i=0;i<64;i++){ x-=w[i]; if(x<=0) return ALL_SQ[i]; }
  return ALL_SQ[63];
}
function streak(){
  const set=new Set(S.days); let n=0; const d=new Date();
  if(!set.has(today())) d.setDate(d.getDate()-1);
  for(;;){ const k=dayKey(d); if(set.has(k)){n++; d.setDate(d.getDate()-1);} else break; }
  return n;
}
const doneToday = key => ((S.log[today()]||{})[key]||0);

/* ============================== жизненный цикл экранов ============================== */
let timers=[], cleanups=[];
function later(fn,ms){ const id=setTimeout(fn,ms); timers.push(id); return id; }
function every(fn,ms){ const id=setInterval(fn,ms); timers.push(id); return id; }
function resetScreen(){
  timers.forEach(x=>{clearTimeout(x);clearInterval(x);}); timers=[];
  cleanups.forEach(f=>{try{f()}catch(e){ /* экран уже закрыт */ }}); cleanups=[];
  try{ speechSynthesis.cancel(); }catch(e){ /* нет синтеза речи */ }
  $$('.overlay').forEach(o=>o.remove());
  document.onkeydown=null;
  window.scrollTo(0,0);
}
function screen(html,cls){ resetScreen(); app.className=cls||''; app.innerHTML=html; tgAfterScreen(); }
function on(id,ev,fn){ const el=document.getElementById(id); if(el) el.addEventListener(ev,fn); return el; }
function topBar(title,right=''){ return `<div class="top"><button class="back" id="back" aria-label="${t('Назад')}">← ${t('Назад')}</button><div class="spacer"></div>${right}</div><h2>${title}</h2>`; }
function bindBack(fn){ on('back','click',fn||home); }
function overlay(html){ const ov=document.createElement('div'); ov.className='overlay'; ov.setAttribute('role','dialog'); ov.innerHTML=html; document.body.appendChild(ov); return ov; }
function askConfirm(text,yesLabel,onYes){
  const ov=overlay(`<div class="card dlg"><p class="dlgt">${text}</p><div class="row"><button class="btn bad wide" data-y>${yesLabel}</button><button class="btn wide" data-n>${t('Отмена')}</button></div></div>`);
  ov.querySelector('[data-n]').onclick=()=>ov.remove();
  ov.querySelector('[data-y]').onclick=()=>{ ov.remove(); onYes(); };
}
function toast(text){
  const el=document.createElement('div'); el.className='toast'; el.setAttribute('role','status'); el.textContent=text;
  document.body.appendChild(el); setTimeout(()=>el.remove(),2600);
}
/* клавиши 1–9 выбирают варианты ответа на компьютере */
function keyOptions(container){
  document.onkeydown=e=>{
    if(e.target&&/input|textarea|select/i.test(e.target.tagName)) return;
    const n=+e.key; if(!(n>=1&&n<=9)) return;
    const b=container.querySelectorAll('.opts .btn')[n-1]; if(b&&!b.disabled){ e.preventDefault(); b.click(); }
  };
}
async function shareLink(text,path){
  const url=(/^https?:/.test(location.protocol)?location.origin:'https://chess.fitxperts.online')+'/'+path;
  try{
    if(navigator.share){ await navigator.share({title:t('Вслепую'),text,url}); return; }
    await navigator.clipboard.writeText(text+' '+url); toast(t('Скопировано — вставь в чат'));
  }catch(e){ if(e&&e.name!=='AbortError') toast(t('Не получилось поделиться')); }
}
async function share(text){
  const url=location.origin&&/^https?:/.test(location.protocol)?location.origin+'/':'https://chess.fitxperts.online/';
  try{
    if(navigator.share){ await navigator.share({title:t('Вслепую'),text,url}); return; }
    await navigator.clipboard.writeText(text+' '+url); toast(t('Скопировано — вставь в чат'));
  }catch(e){ if(e&&e.name!=='AbortError') toast(t('Не получилось поделиться')); }
}

/* ============================== голос ============================== */
let voices={};
function pickVoices(){ try{ const v=speechSynthesis.getVoices(); voices={ru:v.find(x=>/^ru/i.test(x.lang))||null, en:v.find(x=>/^en/i.test(x.lang))||null}; }catch(e){ voices={}; } }
try{ pickVoices(); speechSynthesis.onvoiceschanged=pickVoices; }catch(e){ /* нет синтеза речи */ }
const hasTTS = () => typeof speechSynthesis!=='undefined';
const TTS={at:0,end:0};   // когда приложение начало и закончило говорить — чтобы «без рук» не слышал сам себя
function ttsBusy(){ const now=Date.now(); return (window.speechSynthesis&&speechSynthesis.speaking)||now-TTS.at<400||now-TTS.end<700; }
function speak(text,force){
  if(!(S.settings.voice||force)||!hasTTS()) return;
  try{ speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text); u.lang=VL==='en'?'en-US':'ru-RU'; if(voices[VL]) u.voice=voices[VL]; u.rate=S.settings.rate; TTS.at=Date.now(); u.onend=u.onerror=()=>{ TTS.end=Date.now(); }; speechSynthesis.speak(u); }catch(e){ /* браузер без голоса */ }
}
const FILE_SP = {ru:['а','бэ','цэ','дэ','е','эф','жэ','аш'], en:['ay','bee','see','dee','ee','ef','gee','aitch']};
const RANK_SP = {ru:['один','два','три','четыре','пять','шесть','семь','восемь'], en:['one','two','three','four','five','six','seven','eight']};
const sqSpeechIn = (lang,s) => FILE_SP[lang][fOf(s)]+' '+RANK_SP[lang][rOf(s)];
const sqSpeech = s => sqSpeechIn(VL,s);
function sanSpeechIn(lang,san){
  const ru=lang==='ru'; let out;
  if(/^O-O-O/.test(san)) out=ru?'длинная рокировка':'castles queenside';
  else if(/^O-O/.test(san)) out=ru?'короткая рокировка':'castles kingside';
  else{
    const m=san.match(/^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?/);
    if(!m) return san;
    const parts=[];
    if(m[1]) parts.push(PNAME[lang][m[1].toLowerCase()]); else if(m[4]) parts.push(ru?'пешка':'pawn');
    if(m[4]) parts.push(ru?'бьёт':'takes');
    parts.push(sqSpeechIn(lang,m[5]));
    if(m[7]) parts.push(ru?'с превращением в '+RU_ACC[m[7].toLowerCase()]:'promotes to '+PNAME.en[m[7].toLowerCase()]);
    out=parts.join(' ');
  }
  if(san.includes('#')) out+=ru?', мат':', checkmate'; else if(san.includes('+')) out+=ru?', шах':', check';
  return out;
}
const sanSpeech = san => sanSpeechIn(VL,san);
function nota(san){
  if(notation()==='en') return san;
  return san.replace(/^O-O-O/,'0-0-0').replace(/^O-O/,'0-0')
    .replace(/^K/,'Кр').replace(/^Q/,'Ф').replace(/^R/,'Л').replace(/^B/,'С').replace(/^N/,'К')
    .replace(/=Q/,'=Ф').replace(/=R/,'=Л').replace(/=B/,'=С').replace(/=N/,'=К');
}
const PIECE_LETTER = {ru:{K:'Кр',Q:'Ф',R:'Л',B:'С',N:'К'}, en:{K:'K',Q:'Q',R:'R',B:'B',N:'N'}};

/* ============================== доска ============================== */
function pieceSpan(p){ return `<span class="pc ${p.color}" aria-hidden="true">${GLYPH[p.type]}</span>`; }
function boardHTML(o={}){
  const get=o.get||(()=>null), flip=!!o.flip, hl=o.hl||{}, coords=o.coords!==false, pieces=o.pieces!==false;
  let h=`<div class="board${o.small?' small':''}${o.click?' click':''}" ${o.id?`id="${o.id}"`:''} role="grid" aria-label="${t('Шахматная доска')}">`;
  for(let ri=0;ri<8;ri++) for(let fi=0;fi<8;fi++){
    const r=flip?ri:7-ri, f=flip?7-fi:fi, s=FILES[f]+(r+1);
    const p=pieces?get(s):null;
    h+=`<div class="sq ${(f+r)%2===1?'l':'d'}${hl[s]?' '+hl[s]:''}" data-sq="${s}"${o.click?' role="gridcell"':''}>${p?pieceSpan(p):''}`+
       `${coords&&fi===0?`<span class="cr">${r+1}</span>`:''}${coords&&ri===7?`<span class="cf">${FILES[f]}</span>`:''}</div>`;
  }
  return h+'</div>';
}
const getterFromMap = m => s => (own(m,s)?m[s]:null);
const getterFromGame = g => s => g.get(s);

/* ============================== геометрия ============================== */
const KN = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const KG = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const DIRS = {r:[[1,0],[-1,0],[0,1],[0,-1]], b:[[1,1],[1,-1],[-1,1],[-1,-1]]};
DIRS.q = DIRS.r.concat(DIRS.b);
function knightBFS(a){
  const dist={[a]:0}, prev={}, q=[a];
  while(q.length){ const s=q.shift(); for(const [df,dr] of KN){ const x=sqAt(fOf(s)+df,rOf(s)+dr); if(x&&dist[x]===undefined){dist[x]=dist[s]+1;prev[x]=s;q.push(x);} } }
  return {dist,prev};
}
function attacks(type,from,blockers){
  const res=[]; const f0=fOf(from), r0=rOf(from);
  if(type==='n'||type==='k'){ for(const [df,dr] of (type==='n'?KN:KG)){ const x=sqAt(f0+df,r0+dr); if(x) res.push(x); } return res; }
  for(const [df,dr] of DIRS[type]){ let f=f0+df, r=r0+dr; while(f>=0&&f<8&&r>=0&&r<8){ const x=FILES[f]+(r+1); res.push(x); if(blockers&&blockers.has(x)) break; f+=df; r+=dr; } }
  return res;
}

/* ============================== генераторы заданий ============================== */
function genColor(){
  const s=weightedSquare(); const a=isLight(s)?'l':'d';
  return {html:t('Какого цвета поле {s}?',{s:`<b>${s}</b>`}), say:tv('Поле {s}',{s:sqSpeech(s)}), opts:[['l',t('Светлое')],['d',t('Тёмное')]], answer:a, sq:s,
    explain:t('{s} — {c}. Подсказка: a1 тёмное; если сумма номера вертикали (a=1…h=8) и горизонтали чётная — поле тёмное.',{s,c:a==='l'?t('светлое'):t('тёмное')}),
    board:{hl:{[s]:'hl'}}};
}
function genDiag(){
  const a=pick(ALL_SQ); const fa=fOf(a), ra=rOf(a);
  const same=ALL_SQ.filter(s=>s!==a && Math.abs(fOf(s)-fa)===Math.abs(rOf(s)-ra));
  let b; const yes=Math.random()<0.5;
  if(yes) b=pick(same);
  else { // «почти» диагональ — чаще ловушки
    const near=ALL_SQ.filter(s=>s!==a && !same.includes(s) && Math.abs(Math.abs(fOf(s)-fa)-Math.abs(rOf(s)-ra))===1);
    b = Math.random()<0.7 && near.length ? pick(near) : pick(ALL_SQ.filter(s=>s!==a&&!same.includes(s)));
  }
  const hl={[a]:'hl',[b]:yes?'hlok':'hlbad'};
  const df=Math.abs(fOf(b)-fa), dr=Math.abs(rOf(b)-ra);
  return {html:t('{a} и {b} на одной диагонали?',{a:`<b>${a}</b>`,b:`<b>${b}</b>`}), say:tv('{a} и {b}',{a:sqSpeech(a),b:sqSpeech(b)}), opts:[['y',t('Да')],['n',t('Нет')]], answer:yes?'y':'n',
    explain: yes?t('Да: по вертикалям и горизонталям сдвиг одинаковый ({n}).',{n:df}):t('Нет: сдвиг по вертикалям {f}, по горизонталям {r} — должны совпадать.',{f:df,r:dr}),
    board:{hl}};
}
function genKnight(){
  const a=pick(ALL_SQ); const {dist,prev}=knightBFS(a);
  const want=pick([1,2,2,3,3,3,4,4]);
  let cands=ALL_SQ.filter(s=>dist[s]===want); if(!cands.length) cands=ALL_SQ.filter(s=>dist[s]>0);
  const b=pick(cands); const path=[b]; while(path[0]!==a) path.unshift(prev[path[0]]);
  const hl={}; path.forEach((s,i)=>{ hl[s]= i===0||i===path.length-1?'hl':'dot'; });
  return {html:t('Конь на {a}. За сколько ходов он дойдёт до {b}?',{a:`<b>${a}</b>`,b:`<b>${b}</b>`}), say:tv('Конь {a}, до {b}',{a:sqSpeech(a),b:sqSpeech(b)}),
    opts:[1,2,3,4,5,6].map(n=>[String(n),String(n)]), answer:String(dist[b]), three:true,
    explain:t('Минимум {n}: {p}',{n:dist[b],p:path.join(' → ')}), board:{hl, get:getterFromMap({[a]:{type:'n',color:'w'}})}};
}
function genAttack(){
  const type=pick(['q','r','b','n','k','r','b','q']);
  const from=pick(ALL_SQ); const blockers=new Set(); let blk=null;
  if('qrb'.includes(type) && Math.random()<0.5){
    const ray=attacks(type,from,null).filter(s=>{const df=Math.sign(fOf(s)-fOf(from)), dr=Math.sign(rOf(s)-rOf(from)); return sqAt(fOf(s)+df,rOf(s)+dr);});
    if(ray.length){ blk=pick(ray); blockers.add(blk); }
  }
  const att=attacks(type,from,blockers).filter(s=>s!==blk);
  const yes=Math.random()<0.5 && att.length>0;
  let target;
  if(yes) target=pick(att);
  else{
    let pool=ALL_SQ.filter(s=>s!==from&&s!==blk&&!att.includes(s));
    if(blk){ const behind=attacks(type,from,null).filter(s=>pool.includes(s)); if(behind.length&&Math.random()<0.6) pool=behind; }
    target=pick(pool);
  }
  const P={type,color:'w'}; const map={[from]:P}; if(blk) map[blk]={type:'p',color:'b'};
  const v={p:cap(label(P)),from:`<b>${from}</b>`,blk:`<b>${blk}</b>`,to:`<b>${target}</b>`,n:pname(type)};
  return {html:t('{p} на {from}.',v)+(blk?' '+t('На {blk} стоит пешка.',v):'')+' '+t('Бьёт ли {n} поле {to}?',v),
    say:tv('{n} {from}',{n:PNAME[VL][type],from:sqSpeech(from)})+(blk?tv(', пешка {s}',{s:sqSpeech(blk)}):'')+'. '+tv('Бьёт {s}?',{s:sqSpeech(target)}),
    opts:[['y',t('Да')],['n',t('Нет')]], answer:yes?'y':'n',
    explain: yes?t('Да, {s} под ударом.',{s:target}):(blk&&attacks(type,from,null).includes(target)?t('Нет: путь перекрыт пешкой на {s}.',{s:blk}):t('Нет, {n} с {a} туда не достаёт.',{n:pname(type),a:from})),
    board:{get:getterFromMap(map), hl:Object.fromEntries(att.map(s=>[s,'dot']).concat([[target,yes?'hlok':'hlbad']]))}};
}
const DRILLS = {
  color:{title:'Цвет поля', gen:genColor},
  diag:{title:'Диагонали', gen:genDiag},
  knight:{title:'Маршрут коня', gen:genKnight},
  attack:{title:'Бьёт ли фигура', gen:genAttack},
};

/* ============================== спринт 60 секунд ============================== */
function sprintResult(key,title,score,wrong,again){
  const prev=S.best[key]||0; const rec=score>prev; if(rec) S.best[key]=score; logDone(key);
  const acc=score+wrong?Math.round(score*100/(score+wrong)):0;
  screen(`<div class="col">${topBar(t(title))}<div class="card center">
    <div class="muted">${t('Результат за 60 секунд')}</div><div class="big">${score}</div>
    <p>${t('Точность {a}% · рекорд {r}',{a:acc,r:Math.max(prev,score)})}${rec&&prev?' — '+t('новый рекорд!'):''}</p>
    <p class="muted small">${acc<85?t('Точность важнее скорости: сначала добейся 90%+, потом разгоняйся.'):t('Хорошая точность — теперь бей рекорд по скорости.')}</p></div>
    <div class="row"><button class="btn primary wide" id="again">${t('Ещё раз')}</button><button class="btn wide" id="hm">${t('Домой')}</button></div>
    <button class="btn ghost wide" id="sh" style="margin-top:8px">↗ ${t('Поделиться результатом')}</button></div>`);
  bindBack(); on('again','click',again); on('hm','click',home);
  on('sh','click',()=>share(t('Мой результат в «{d}»: {n} за 60 секунд, точность {a}%. Тренажёр шахмат вслепую:',{d:t(title),n:score,a:acc})));
}
function startSprint(key){
  const d=DRILLS[key]; const DUR=60000; let score=0, wrong=0, q=null, locked=false;
  screen(`<div class="col">${topBar(t(d.title),'<span class="timer" id="tm">60</span>')}
    <div class="bar"><i id="pb"></i></div>
    <div class="row muted small"><span>${t('Верно')}: <b id="sc">0</b></span><div class="spacer"></div><span>${t('Ошибок')}: <b id="wr">0</b></span></div>
    <div id="qa"></div><p class="muted small kbdhint">${t('На компьютере: клавиши 1–6 выбирают ответ.')}</p></div>`);
  bindBack();
  const qa=$('#qa');
  function next(){
    locked=false; q=d.gen();
    qa.innerHTML=`<div class="prompt" aria-live="polite">${q.html}</div><div class="opts ${q.three?'three':''}">${q.opts.map(([v,x])=>`<button class="btn" data-v="${v}">${x}</button>`).join('')}</div><div class="fb" id="fb" aria-live="polite"></div><div id="ex"></div>`;
    qa.querySelectorAll('.opts .btn').forEach(b=>{ b.onclick=()=>answer(b.dataset.v,b); });
    if(S.settings.voiceDrills) speak(q.say);
  }
  function answer(v,btn){
    if(locked) return; locked=true;
    const ok=v===q.answer; recAcc(key,ok); if(q.sq) recSq(q.sq,ok);
    if(ok){ score++; $('#sc').textContent=score; btn.classList.add('ok'); later(next,220); }
    else{
      wrong++; $('#wr').textContent=wrong; btn.classList.add('bad'); tgHaptic('bad'); try{navigator.vibrate&&navigator.vibrate(60)}catch(e){ /* нет вибро */ }
      qa.querySelector(`.btn[data-v="${q.answer}"]`).classList.add('ok');
      $('#fb').className='fb bad'; $('#fb').textContent=q.explain;
      $('#ex').innerHTML=boardHTML(Object.assign({small:true},q.board));
      $('#ex').insertAdjacentHTML('beforeend',`<button class="btn primary wide" id="nx">${t('Дальше')}</button>`);
      on('nx','click',next);
    }
  }
  const endAt=Date.now()+DUR;
  const pb=$('#pb'); pb.style.transition='none'; pb.style.width='100%';
  requestAnimationFrame(()=>{ pb.style.transition=`width ${DUR}ms linear`; pb.style.width='0%'; });
  every(()=>{ const left=Math.max(0,Math.ceil((endAt-Date.now())/1000)); const tm=$('#tm'); if(tm) tm.textContent=left; if(left<=0){ save(); sprintResult(key,d.title,score,wrong,()=>startSprint(key)); } },250);
  keyOptions(qa);
  next();
}

/* ============================== координаты: найди поле ============================== */
function startCoords(){
  const DUR=60000; let score=0, wrong=0, target=null, locked=false;
  const st=S.settings;
  screen(`<div class="col">${topBar(t('Координаты'),'<span class="timer" id="tm">60</span>')}
    <div class="bar"><i id="pb"></i></div>
    <div class="row muted small"><span>${t('Верно')}: <b id="sc">0</b></span><div class="spacer"></div><span>${t('Ошибок')}: <b id="wr">0</b></span></div>
    <div class="prompt" aria-live="polite">${t('Нажми на поле')} <b id="tg">—</b></div>
    <div id="bd"></div>
    <div class="row wrap center" style="justify-content:center;gap:14px">
      <label class="chk"><input type="checkbox" id="c_show" ${st.coordsShow?'checked':''}> ${t('Подписи полей')}</label>
      <label class="chk"><input type="checkbox" id="c_flip" ${st.coordsFlip?'checked':''}> ${t('За чёрных')}</label>
    </div></div>`);
  bindBack();
  function draw(hl){ $('#bd').innerHTML=boardHTML({pieces:false,coords:st.coordsShow,flip:st.coordsFlip,click:true,hl:hl||{},id:'cb'}); $('#cb').onclick=tap; }
  function next(){ locked=false; let s; do{ s=weightedSquare(); }while(s===target); target=s; $('#tg').textContent=s; draw(); if(S.settings.voiceDrills) speak(sqSpeech(s)); }
  function tap(e){
    const el=e.target.closest('[data-sq]'); if(!el||locked) return;
    const s=el.dataset.sq; const ok=s===target; locked=true; recAcc('coords',ok); recSq(target,ok);
    if(ok){ score++; $('#sc').textContent=score; draw({[s]:'hlok'}); later(next,160); }
    else { wrong++; $('#wr').textContent=wrong; draw({[s]:'hlbad',[target]:'hlok'}); tgHaptic('bad'); try{navigator.vibrate&&navigator.vibrate(60)}catch(err){ /* нет вибро */ } later(next,700); }
  }
  on('c_show','change',e=>{ st.coordsShow=e.target.checked; save(); draw(); });
  on('c_flip','change',e=>{ st.coordsFlip=e.target.checked; save(); draw(); });
  const endAt=Date.now()+DUR;
  const pb=$('#pb'); requestAnimationFrame(()=>{ pb.style.transition=`width ${DUR}ms linear`; pb.style.width='0%'; });
  every(()=>{ const left=Math.max(0,Math.ceil((endAt-Date.now())/1000)); const tm=$('#tm'); if(tm) tm.textContent=left; if(left<=0){ save(); sprintResult('coords','Координаты',score,wrong,startCoords); } },250);
  next();
}

/* ============================== вопросы по позиции ============================== */
const DISTRACT = [{type:'n',color:'w'},{type:'b',color:'b'},{type:'r',color:'w'},{type:'q',color:'b'},{type:'p',color:'w'},{type:'p',color:'b'},{type:'b',color:'w'},{type:'n',color:'b'}];
function qWhatOn(get, focusSquares){
  const occ=ALL_SQ.filter(s=>get(s));
  let s;
  if(focusSquares&&focusSquares.length&&Math.random()<0.75) s=pick(focusSquares);
  else if(Math.random()<0.75&&occ.length) s=pick(occ);
  else { const near=ALL_SQ.filter(x=>!get(x)&&occ.some(o=>kdist(o,x)<=1)); s=near.length?pick(near):pick(ALL_SQ); }
  const right=label(get(s));
  const pool=new Set([t('пусто')]); occ.forEach(o=>pool.add(label(get(o)))); DISTRACT.forEach(p=>pool.add(label(p)));
  pool.delete(right);
  const opts=shuffle([right].concat(shuffle([...pool]).slice(0,3)));
  return {html:t('Что стоит на {s}?',{s:`<b>${s}</b>`}), say:tv('Что стоит на {s}?',{s:sqSpeech(s)}), opts:opts.map(o=>[o,o]), answer:right, sq:s, explain:t('На {s}: {p}.',{s,p:right})};
}
function qWhere(get, preferSquares){
  const occ=ALL_SQ.filter(s=>get(s)); const byLabel=new Map();
  occ.forEach(s=>{const l=label(get(s)); if(!byLabel.has(l)) byLabel.set(l,[]); byLabel.get(l).push(s);});
  const uniq=occ.filter(s=>byLabel.get(label(get(s))).length===1);
  if(!uniq.length) return null;
  const pref=uniq.filter(s=>preferSquares&&preferSquares.includes(s));
  const nonPawn=(pref.length?pref:uniq).filter(s=>get(s).type!=='p');
  const s=pick(nonPawn.length?nonPawn:(pref.length?pref:uniq));
  const ds=new Set(); const f=fOf(s), r=rOf(s);
  [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1],[2,1],[1,2]].forEach(([a,b])=>{const x=sqAt(f+a,r+b); if(x) ds.add(x);});
  occ.forEach(o=>{ if(o!==s) ds.add(o); });
  ds.delete(s);
  const opts=shuffle([s].concat(shuffle([...ds]).slice(0,3)));
  const l=label(get(s));
  return {html:t('Где стоит {p}?',{p:`<b>${l}</b>`}), say:tv('Где стоит {p}?',{p:labelIn(VL,get(s))}), opts:opts.map(o=>[o,o]), answer:s, sq:s, explain:t('{p} — на {s}.',{p:cap(l),s})};
}
/* опрос из нескольких вопросов, потом раскрытие доски */
function runQuiz(container, qs, accKey, onDone){
  let i=0, correct=0; const marks={};
  keyOptions(container);
  function show(){
    if(i>=qs.length){ document.onkeydown=null; onDone(correct,marks); return; }
    const q=qs[i];
    container.innerHTML=`<div class="muted small center">${t('Вопрос {i} из {n}',{i:i+1,n:qs.length})}</div><div class="prompt" aria-live="polite">${q.html}</div>
      <div class="opts">${q.opts.map(([v,x])=>`<button class="btn" data-v="${esc(v)}">${esc(x)}</button>`).join('')}</div><div class="fb" id="fb" aria-live="polite"></div>`;
    if(S.settings.voiceDrills) speak(q.say);
    container.querySelectorAll('.opts .btn').forEach(b=>{ b.onclick=()=>{
      container.querySelectorAll('.opts .btn').forEach(x=>{ x.disabled=true; });
      const ok=b.dataset.v===q.answer; recAcc(accKey,ok);
      if(ok){ correct++; b.classList.add('ok'); marks[q.sq]='hlok'; }
      else { b.classList.add('bad'); container.querySelectorAll('.opts .btn').forEach(x=>{ if(x.dataset.v===q.answer) x.classList.add('ok'); }); marks[q.sq]='hlbad'; tgHaptic('bad'); try{navigator.vibrate&&navigator.vibrate(60)}catch(e){ /* нет вибро */ } }
      const fb=$('#fb'); fb.className='fb '+(ok?'ok':'bad'); fb.textContent=ok?t('Верно'):q.explain;
      i++; later(show, ok?700:1600);
    }; });
  }
  show();
}
/* ============================== упражнение «Запомни позицию» ============================== */
function startMemory(){
  const N=S.levels.memory; const map={}; const sqs=shuffle(ALL_SQ).slice(0,N);
  let wk=false,bk=false;
  sqs.forEach(s=>{
    let type=pick(['p','p','n','b','r','q','k','n','b','r']);
    const color=Math.random()<0.5?'w':'b';
    if(type==='k'){ if(color==='w'?wk:bk) type='n'; else if(color==='w') wk=true; else bk=true; }
    if(type==='p'&&(s[1]==='1'||s[1]==='8')) type='b';
    map[s]={type,color};
  });
  const get=getterFromMap(map); const showMs=Math.round(3000+N*800);
  screen(`<div class="col">${topBar(t('Запомни позицию'),`<span class="pill">${N} ${t('фиг.')}</span>`)}
    <p class="muted">${t('Запомни, где что стоит. Потом доска исчезнет — ответишь на 3 вопроса.')}</p>
    <div class="bar"><i id="pb"></i></div><div id="bd">${boardHTML({get})}</div><div id="qz"></div></div>`);
  bindBack();
  const pb=$('#pb'); requestAnimationFrame(()=>{ pb.style.transition=`width ${showMs}ms linear`; pb.style.width='0%'; });
  later(()=>{
    $('#bd').innerHTML=`<div class="hidden-board">${t('Доска спрятана.')}<br>${t('Представь позицию.')}</div>`; $('#pb').parentNode.style.visibility='hidden';
    const qs=[]; const used=new Set();
    for(let k=0;k<12&&qs.length<3;k++){
      const q = (k%2===1) ? qWhere(get) : qWhatOn(get);
      if(q && !used.has(q.sq)){ used.add(q.sq); qs.push(q); }
    }
    runQuiz($('#qz'), qs, 'memory', (correct,marks)=>{
      let msg;
      if(correct===qs.length){ S.levels.memory=Math.min(20,N+1); msg=t('Все верно! Следующий раунд — {n} фигур.',{n:S.levels.memory}); }
      else if(correct<=1){ S.levels.memory=Math.max(2,N-1); msg=t('Снижаю до {n} фигур — закрепим.',{n:S.levels.memory}); }
      else msg=t('Почти. Остаёмся на этом уровне.');
      S.best.memory=Math.max(S.best.memory||0, correct===qs.length?N:0); logDone('memory');
      $('#bd').innerHTML=boardHTML({get, hl:marks});
      $('#qz').innerHTML=`<div class="fb ${correct===qs.length?'ok':''}">${t('{c} из {n}.',{c:correct,n:qs.length})} ${msg}</div>
        <p class="muted small center">${t('Совет: запоминай не поля по одному, а связи — «конь защищает слона», «ладья на одной линии с королём».')}</p>
        <div class="row"><button class="btn primary wide" id="again">${t('Ещё раунд')}</button><button class="btn wide" id="hm">${t('Домой')}</button></div>`;
      on('again','click',startMemory); on('hm','click',home);
    });
  }, showMs);
}
/* ============================== дебютная база ============================== */
const BOOK = [
  ['Итальянская партия','e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8'],
  ['Испанская партия','e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7'],
  ['Сицилианская, Найдорф','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7'],
  ['Французская защита','e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 O-O Nf3 c5 dxc5 Nc6 Bd3 f6'],
  ['Защита Каро-Канн','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6'],
  ['Ферзевый гамбит','d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7'],
  ['Староиндийская защита','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5'],
  ['Лондонская система','d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6 Ne5 Bb7 f4 Ne7'],
  ['Скандинавская защита','e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6 Bd2 c6 Qe2 Bb4 O-O-O Nbd7'],
  ['Славянская защита','d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7 e4 Bg6'],
  ['Английское начало','c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 Nf3 Nc6 O-O Be7 d3 O-O a3 Be6 b4 f6'],
  ['Шотландская партия','e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 g6 f4 Bg7'],
  ['Русская партия','e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4 Nb4 Be2 O-O Nc3 Bf5'],
  ['Принятый ферзевый гамбит','d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Qe2 b5 Bd3 cxd4 exd4 Nc6 Nc3 Be7'],
  ['Защита Нимцовича','d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7'],
];
/* ============================== встроенный движок (запасной) ============================== */
const VAL={p:100,n:320,b:330,r:500,q:900,k:0};
function evalPos(g){
  let s=0; const b=g.board();
  for(let i=0;i<8;i++) for(let j=0;j<8;j++){ const p=b[i][j]; if(!p) continue;
    const r=7-i, f=j; let v=VAL[p.type];
    const cen=(3.5-Math.abs(f-3.5))+(3.5-Math.abs(r-3.5));
    if(p.type==='n') v+=cen*6; else if(p.type==='b') v+=cen*3; else if(p.type==='q') v+=cen;
    else if(p.type==='p'){ const adv=p.color==='w'?r-1:6-r; v+=adv*6+((f===3||f===4)?8:0); }
    else if(p.type==='k'){ const homeRank=p.color==='w'?r===0:r===7; v+=homeRank?15:-10; }
    s+= p.color==='w'?v:-v;
  }
  return g.turn()==='w'?s:-s;
}
function negamax(g,depth,alpha,beta,ply){
  if(g.in_checkmate()) return -100000+ply;
  if(g.in_draw()||g.in_stalemate()) return 0;
  if(depth===0) return evalPos(g);
  const ms=g.moves({verbose:true}).sort((a,b)=>(b.captured?VAL[b.captured]:0)-(a.captured?VAL[a.captured]:0));
  let best=-Infinity;
  for(const m of ms){ g.move(m); const v=-negamax(g,depth-1,-beta,-alpha,ply+1); g.undo(); if(v>best) best=v; if(v>alpha) alpha=v; if(alpha>=beta) break; }
  return best;
}
function builtinMove(fen,depth,noise){
  const g=new Chess(fen); const ms=shuffle(g.moves({verbose:true}));
  let best=null,bv=-Infinity;
  for(const m of ms){ g.move(m); const v=-negamax(g,depth-1,-Infinity,Infinity,1)+(Math.random()*2-1)*noise; g.undo(); if(v>bv){bv=v;best=m;} }
  return best;
}
/* тот же перебор в отдельном потоке (public/builtin.js): экран не замирает, пока движок думает */
const Builtin={ w:null, seq:0, wait:Object.create(null), broken:false,
  move(fen,depth,noise){
    if(!this.broken&&!this.w){ try{ this.w=new Worker('/builtin.js'); this.w.onmessage=e=>{ const d=e.data||{}; const f=this.wait[d.id]; if(f){ delete this.wait[d.id]; f(d.move||null); } }; this.w.onerror=()=>{ this.broken=true; this.w=null; const ws=this.wait; this.wait=Object.create(null); for(const k in ws) ws[k](undefined); }; }catch(e){ this.broken=true; this.w=null; } }
    if(!this.w) return Promise.resolve(builtinMove(fen,depth,noise));
    const id=++this.seq;
    return new Promise(res=>{
      const to=setTimeout(()=>{ if(this.wait[id]){ delete this.wait[id]; res(builtinMove(fen,Math.min(depth,2),noise)); } },20000);
      this.wait[id]=m=>{ clearTimeout(to); res(m===undefined?builtinMove(fen,Math.min(depth,2),noise):m); };
      this.w.postMessage({id,fen,depth,noise});
    });
  }
};
/* ============================== Stockfish ============================== */
/* Свой сервер (public/stockfish, GPL-3): WebAssembly там, где он есть, иначе asm.js. Офлайн — из кэша сервис-воркера. */
function wasmOk(){ try{ return typeof WebAssembly==='object'&&WebAssembly.validate(Uint8Array.of(0,0x61,0x73,0x6d,1,0,0,0)); }catch(e){ return false; } }
const Engine={ worker:null, ready:false, failed:false, waiting:null, queue:Promise.resolve(), asm:false,
  init(){
    if(this.worker||this.failed) return;
    // WASM не поднялся за 8 с (не скачался .wasm, старый Safari) — один раз пробуем asm.js, потом — встроенный движок
    const url=(!this.asm&&wasmOk())?'/stockfish/stockfish.wasm.js':'/stockfish/stockfish.js';
    const w0={};
    const fallback=()=>{ if(this.ready||this.worker!==w0.w) return; try{ this.worker&&this.worker.terminate(); }catch(e){ /* уже остановлен */ }
      this.worker=null; if(this.waiting){const w=this.waiting;this.waiting=null;w(null);}
      if(!this.asm&&url.endsWith('wasm.js')){ this.asm=true; this.init(); } else this.failed=true; };
    try{
      this.worker=w0.w=new Worker(url);
      this.worker.onmessage=e=>{ const line=String(e.data);
        if(line==='uciok'||line==='readyok'){ this.ready=true; this.failed=false; }
        if(line.startsWith('bestmove')&&this.waiting){ const w=this.waiting; this.waiting=null; w(line.split(' ')[1]); } };
      this.worker.onerror=fallback;
      this.worker.postMessage('uci'); this.worker.postMessage('isready');
      setTimeout(fallback, url.endsWith('wasm.js')?8000:15000);
    }catch(e){ this.worker=w0.w=null; fallback(); }
  },
  best(fen,skill,movetime){
    if(!this.ready||this.failed) return Promise.resolve(null);
    const job=this.queue.then(()=>this._best(fen,skill,movetime));
    this.queue=job.catch(()=>null);
    return job;
  },
  _best(fen,skill,movetime){
    if(!this.ready||this.failed) return Promise.resolve(null);
    return new Promise(res=>{
      const to=setTimeout(()=>{ if(this.waiting){this.waiting=null; res(null);} }, movetime+6000);
      this.waiting=uci=>{ clearTimeout(to); res(uci); };
      this.worker.postMessage('ucinewgame');
      this.worker.postMessage('setoption name Skill Level value '+skill);
      this.worker.postMessage('position fen '+fen);
      this.worker.postMessage('go movetime '+movetime);
    });
  }
};
const LEVELS=[
  {n:1,name:'Новичок',  kind:'b',depth:1,noise:150},
  {n:2,name:'Любитель', kind:'b',depth:2,noise:60},
  {n:3,name:'Клубный',  kind:'sf',skill:0, ms:150, fb:2},
  {n:4,name:'Разрядник',kind:'sf',skill:4, ms:250, fb:3},
  {n:5,name:'Сильный',  kind:'sf',skill:8, ms:400, fb:3},
  {n:6,name:'Кандидат', kind:'sf',skill:12,ms:600, fb:3},
  {n:7,name:'Мастер',   kind:'sf',skill:16,ms:800, fb:3},
  {n:8,name:'Максимум', kind:'sf',skill:20,ms:1200,fb:3},
];
async function engineMove(g,lvl){
  const L=LEVELS[lvl-1]; const fen=g.fen();
  if(L.kind==='sf'){
    Engine.init();
    for(let i=0;i<30&&!Engine.ready&&!Engine.failed;i++) await new Promise(r=>setTimeout(r,200));
    const uci=await Engine.best(fen,L.skill,L.ms);
    if(uci&&uci!=='(none)') return {from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'};
    const m=await Builtin.move(fen,L.fb,10); return m&&{from:m.from,to:m.to,promotion:m.promotion||'q'};
  }
  const [m]=await Promise.all([Builtin.move(fen,L.depth,L.noise),new Promise(r=>setTimeout(r,350))]);
  return m&&{from:m.from,to:m.to,promotion:m.promotion||'q'};
}
/* ============================== «Партия в уме» ============================== */
function buildLine(plies){
  const [name,line]=pick(BOOK); const g=new Chess(); const sans=line.split(' ');
  for(const s of sans){ if(g.history().length>=plies) break; if(!g.move(s)) break; }
  while(g.history().length<plies && !g.game_over()){ const m=builtinMove(g.fen(),1,40); if(!m) break; g.move(m); }
  return {name,g};
}
function startMental(){
  const N=S.levels.mental; const {name,g}=buildLine(N); const hist=g.history({verbose:true});
  screen(`<div class="col">${topBar(t('Партия в уме'),`<span class="pill">${N} ${t('полуходов')}</span>`)}
    <p class="muted">${t('Представь начальную расстановку. Я называю ходы — двигай фигуры в голове. Потом 3 вопроса по итоговой позиции.')}</p>
    <div class="card center"><div class="muted small" id="mvn">${t('Готов?')}</div><div class="lastmove" id="mv" aria-live="polite">—</div><div class="muted small" id="who"></div></div>
    <div class="row"><button class="btn primary wide" id="go">${t('Начать')}</button></div>
    <div class="row" style="margin-top:8px" id="pacebox"><span class="muted small">${t('Темп')}:</span><div class="seg" id="pace" style="flex:1">${[2000,3000,4000,6000].map(p=>`<button data-p="${p}" class="${S.settings.pace===p?'on':''}">${p/1000} ${t('с')}</button>`).join('')}<button data-p="0" class="${S.settings.pace===0?'on':''}">${t('по тапу')}</button></div></div>
    <div id="qz"></div></div>`);
  bindBack();
  $$('#pace button').forEach(b=>{ b.onclick=()=>{ S.settings.pace=+b.dataset.p; save(); $$('#pace button').forEach(x=>x.classList.toggle('on',x===b)); }; });
  let i=-1;
  function step(){
    i++;
    if(i>=hist.length){ quiz(); return; }
    const m=hist[i]; const moveNo=Math.floor(i/2)+1;
    $('#mvn').textContent=t('Ход {n} · {i}/{t}',{n:moveNo,i:i+1,t:hist.length});
    $('#mv').textContent=(m.color==='w'?moveNo+'. ':moveNo+'… ')+nota(m.san);
    $('#who').textContent=m.color==='w'?t('белые'):t('чёрные');
    speak((m.color==='w'?tv('Белые: '):tv('Чёрные: '))+sanSpeech(m.san));
    if(S.settings.pace>0) later(step,S.settings.pace);
    else { $('#go').textContent=i+1<hist.length?t('Следующий ход'):t('К вопросам'); }
  }
  on('go','click',()=>{ $('#pacebox').style.display='none'; if(S.settings.pace>0) $('#go').style.display='none'; step(); });
  function quiz(){
    $('#go').style.display='none'; $('#pacebox').style.display='none';
    $('#mvn').textContent=t('Ходы закончились'); $('#mv').textContent='?'; $('#who').textContent=t('Ответь по итоговой позиции');
    const get=getterFromGame(g); const focus=[...new Set(hist.slice(-6).flatMap(m=>[m.to,m.from]))];
    const movedTo=[...new Set(hist.map(m=>m.to))].filter(s=>g.get(s));
    const qs=[]; const used=new Set();
    for(let k=0;k<14&&qs.length<3;k++){ const q=(k%2===1)?qWhere(get,movedTo):qWhatOn(get,focus); if(q&&!used.has(q.sq)){used.add(q.sq);qs.push(q);} }
    runQuiz($('#qz'),qs,'mental',(correct,marks)=>{
      let msg;
      if(correct===qs.length){ S.levels.mental=Math.min(60,N+2); msg=t('Отлично! Дальше {n} полуходов.',{n:S.levels.mental}); }
      else if(correct<=1){ S.levels.mental=Math.max(2,N-2); msg=t('Сокращаю до {n} полуходов.',{n:S.levels.mental}); }
      else msg=t('Почти. Повтори на этом уровне.');
      S.best.mental=Math.max(S.best.mental||0, correct===qs.length?N:0); logDone('mental');
      const moves=hist.map((m,k)=>(k%2===0?`<span class="n">${k/2+1}.</span>`:'')+`<span class="m">${nota(m.san)}</span>`).join(' ');
      $('#qz').innerHTML=`<div class="fb ${correct===qs.length?'ok':''}">${t('{c} из {n}.',{c:correct,n:qs.length})} ${msg}</div>
        ${boardHTML({get,hl:marks})}<p class="muted small">${esc(t(name))}:</p><div class="movelist">${moves}</div>
        <p class="muted small">${t('Метод Колтановского: если сбился — прокрути партию в голове заново с начала, а не угадывай.')}</p>
        <div class="row"><button class="btn primary wide" id="again">${t('Ещё партия')}</button><button class="btn wide" id="hm">${t('Домой')}</button></div>`;
      on('again','click',startMental); on('hm','click',home);
    });
  }
}
/* ============================== разбор ввода хода ============================== */
function normalizeTyped(raw){
  let x=raw.trim().replace(/\s+/g,'');
  if(/^[0OoОо]-?[0OoОо]-?[0OoОо]$/.test(x)) return 'O-O-O';
  if(/^[0OoОо]-?[0OoОо]$/.test(x)) return 'O-O';
  x=x.replace(/^[Кк]р/,'K').replace(/^[Фф]/,'Q').replace(/^[Лл]/,'R').replace(/^С/,'B').replace(/^[Кк]/,'N');
  x=x.replace(/=?Ф$/,'=Q').replace(/=?Л$/,'=R').replace(/=?С$/,'=B').replace(/=?К$/,'=N');
  const map={'а':'a','с':'c','д':'d','е':'e','ф':'f','г':'g','х':'h','б':'b','ц':'c','ж':'g'};
  x=x.split('').map(ch=>map[ch]||ch).join('');
  return x.replace(/[x:+#!?-]/g,'').replace(/^([kqrn])(?=[a-h])/,c=>c.toUpperCase());
}
/* возвращает подходящие легальные ходы */
function matchMove(g,input){
  const legal=g.moves({verbose:true});
  if(input==='O-O') return legal.filter(m=>m.flags.includes('k'));
  if(input==='O-O-O') return legal.filter(m=>m.flags.includes('q'));
  let m=input.match(/^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$/);
  if(m) return legal.filter(x=>x.from===m[1]&&x.to===m[2]&&(!m[3]||x.promotion===m[3].toLowerCase()));
  m=input.match(/^([KQRBN])?([a-h])?([1-8])?([a-h][1-8])=?([QRBN])?$/);
  if(!m) return [];
  const piece=(m[1]||'P').toLowerCase();
  return legal.filter(x=>x.piece===piece&&x.to===m[4]&&(!m[2]||x.from[0]===m[2])&&(!m[3]||x.from[1]===m[3])&&(!m[5]||x.promotion===m[5].toLowerCase()));
}
/* голос → строка хода (русские и английские слова) */
const SP_FILE=Object.assign(Object.create(null),{'а':'a','a':'a','ay':'a','эй':'a','бэ':'b','бе':'b','б':'b','би':'b','b':'b','bee':'b','be':'b','цэ':'c','це':'c','ц':'c','си':'c','c':'c','с':'c','see':'c','sea':'c','дэ':'d','де':'d','д':'d','ди':'d','d':'d','dee':'d','е':'e','э':'e','и':'e','e':'e','ee':'e','эф':'f','еф':'f','ф':'f','f':'f','ef':'f','eff':'f','жэ':'g','же':'g','ж':'g','гэ':'g','ге':'g','г':'g','джи':'g','g':'g','gee':'g','аш':'h','ха':'h','х':'h','эйч':'h','h':'h','aitch':'h','age':'h'});
const SP_NUM=Object.assign(Object.create(null),{'1':'1','один':'1','одна':'1','раз':'1','one':'1','won':'1','2':'2','два':'2','две':'2','two':'2','to':'2','too':'2','3':'3','три':'3','three':'3','tree':'3','4':'4','четыре':'4','four':'4','for':'4','5':'5','пять':'5','five':'5','6':'6','шесть':'6','six':'6','7':'7','семь':'7','seven':'7','8':'8','восемь':'8','eight':'8','ate':'8'});
function parseSpoken(text){
  let x=text.toLowerCase().replace(/ё/g,'е');
  if(/рокир|castl/.test(x)) return /длин|больш|long|queen/.test(x)?'O-O-O':'O-O';
  let piece='', promo='';
  const pm=x.match(/(?:превращ\S*|promot\S*|becomes)\s+(?:в\s+|to\s+|a\s+)?(\S+)/);
  if(pm){ const w=pm[1]; promo=/ферз|queen/.test(w)?'Q':/ладь|rook/.test(w)?'R':/слон|bishop/.test(w)?'B':/кон|knight|night/.test(w)?'N':''; x=x.slice(0,pm.index); }
  if(/корол|king/.test(x)) piece='K'; else if(/ферз|queen/.test(x)) piece='Q'; else if(/ладь|ладей|тура|rook/.test(x)) piece='R'; else if(/слон|bishop/.test(x)) piece='B'; else if(/кон[ьяеё]|конем|лошад|knight|night/.test(x)) piece='N';
  const toks=x.split(/[\s,.;:!?\-–]+/).filter(Boolean).flatMap(tok=>{ const mm=tok.match(/^([a-zа-я]+)(\d)$/); return mm?[mm[1],mm[2]]:[tok]; });
  let s=''; for(const tok of toks){ if(SP_FILE[tok]) s+=SP_FILE[tok]; else if(SP_NUM[tok]) s+=SP_NUM[tok]; else s+=' '; }
  const sqs=s.match(/[a-h][1-8]/g)||[];
  if(!sqs.length) return null;
  if(sqs.length>=2 && !piece) return sqs[sqs.length-2]+sqs[sqs.length-1]+(promo?promo.toLowerCase():'');
  return piece+sqs[sqs.length-1]+(promo?'='+promo:'');
}

/* ============================== панель ввода хода (партия и задачи) ============================== */
/* opts: {g, canMove()->bool, onMove(move), setStatus(text), onError()} */
function moveInputHTML(){
  const L=PIECE_LETTER[notation()];
  return `<div id="choices" class="choices"></div>
    <div class="inputrow"><input id="inp" placeholder="${t('Кf3, e4, 0-0 или «конь эф три»')}" aria-label="${t('Ход')}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"><button class="btn mic" id="mic" title="${t('Сказать ход')}" aria-label="${t('Сказать ход')}">🎤</button><button class="btn primary" id="send">${t('Ход')}</button></div>
    <div class="kp" id="kp">
      <div class="r r6">${[['K',L.K],['Q',L.Q],['R',L.R],['B',L.B],['N',L.N],['',t('пешка')]].map(([v,x])=>`<button class="btn" data-pc="${v}">${x}</button>`).join('')}</div>
      <div class="r r8">${FILES.split('').map(f=>`<button class="btn" data-f="${f}">${f}</button>`).join('')}</div>
      <div class="r r8">${[1,2,3,4,5,6,7,8].map(r=>`<button class="btn" data-r="${r}">${r}</button>`).join('')}</div>
      <div class="r r4"><button class="btn" data-c="O-O">0-0</button><button class="btn" data-c="O-O-O">0-0-0</button><button class="btn" data-c="del" aria-label="${t('Стереть')}">⌫</button><button class="btn primary" data-c="go">${t('Ход')}</button></div>
    </div>`;
}
function bindMoveInput(o){
  const inp=$('#inp'); let kp={piece:'',file:'',rank:''}; let rec=null, recOn=false;
  function kpReset(){ kp={piece:'',file:'',rank:''}; $$('#kp .sel').forEach(x=>x.classList.remove('sel')); }
  function kpShow(){ inp.value=nota(kp.piece+kp.file+kp.rank); }
  function doMove(mv){ $('#choices').innerHTML=''; inp.value=''; kpReset(); o.onMove(mv); }
  function submit(raw,fromVoice){
    if(!o.canMove()) return;
    const g=o.g();
    let x=fromVoice?raw:normalizeTyped(raw);
    if(!fromVoice && !matchMove(g,x).length && /[a-zа-яё]{2,}|\s/i.test(raw)){
      const sp=parseSpoken(raw); if(sp&&matchMove(g,sp).length) x=sp;
      else { const d=vxDecide(g,[raw]); if(d.kind==='one'){ doMove(d.move); return; } if(sp) x=sp; }
    }
    if(!x){ o.setStatus(t('Не понял ход. Пример: Кf3, e4, exd5, 0-0')); return; }
    const ms=matchMove(g,x);
    if(ms.length===1){ doMove(ms[0]); return; }
    if(ms.length===0){ o.onError(nota(x)); return; }
    const promos=[...new Set(ms.map(m=>m.promotion).filter(Boolean))];
    const froms=[...new Set(ms.map(m=>m.from))];
    if(froms.length===1&&promos.length>1){
      o.setStatus(t('Во что превратить пешку?'));
      $('#choices').innerHTML=['q','r','b','n'].map(p=>`<button class="btn" data-pr="${p}">${pname(p)}</button>`).join('');
      $('#choices').querySelectorAll('button').forEach(b=>{ b.onclick=()=>doMove(ms.find(m=>m.promotion===b.dataset.pr)); });
      return;
    }
    o.setStatus(t('Какой фигурой? Выбери, откуда ходит:'));
    $('#choices').innerHTML=froms.map(f=>`<button class="btn" data-fr="${f}">${t('с {s}',{s:f})}</button>`).join('');
    $('#choices').querySelectorAll('button').forEach(b=>{ b.onclick=()=>doMove(ms.find(m=>m.from===b.dataset.fr&&(!m.promotion||m.promotion==='q'))); });
  }
  $$('#kp [data-pc]').forEach(b=>{ b.onclick=()=>{ kp.piece=b.dataset.pc; $$('#kp [data-pc]').forEach(x=>x.classList.toggle('sel',x===b)); kpShow(); }; });
  $$('#kp [data-f]').forEach(b=>{ b.onclick=()=>{ kp.file=b.dataset.f; $$('#kp [data-f]').forEach(x=>x.classList.toggle('sel',x===b)); kpShow(); }; });
  $$('#kp [data-r]').forEach(b=>{ b.onclick=()=>{ kp.rank=b.dataset.r; $$('#kp [data-r]').forEach(x=>x.classList.toggle('sel',x===b)); kpShow(); }; });
  $$('#kp [data-c]').forEach(b=>{ b.onclick=()=>{
    const c=b.dataset.c;
    if(c==='O-O'||c==='O-O-O'){ kpReset(); submit(c,true); }
    else if(c==='del'){ if(kp.rank){kp.rank='';$$('#kp [data-r]').forEach(x=>x.classList.remove('sel'));} else if(kp.file){kp.file='';$$('#kp [data-f]').forEach(x=>x.classList.remove('sel'));} else kpReset(); kpShow(); }
    else if(c==='go'){ if(kp.file&&kp.rank) submit(kp.piece+kp.file+kp.rank,true); else if(inp.value.trim()) submit(inp.value); else o.setStatus(t('Выбери фигуру, вертикаль и горизонталь')); }
  }; });
  on('send','click',()=>{ if(inp.value.trim()) submit(inp.value); });
  inp.addEventListener('keydown',e=>{ if(e.key==='Enter'&&inp.value.trim()) submit(inp.value); });
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ $('#mic').style.display='none'; inp.placeholder=t('Ход текстом или микрофоном клавиатуры: «конь эф три»'); }
  let handsFree=false, alive=true;
  /* ход по всем вариантам распознавателя (src/voice.js): один — делаем, несколько похожих — спрашиваем */
  function voiceAlts(alts){
    const heard=alts[0]||'';
    if(handsFree&&(ttsBusy()||(o.canListen&&!o.canListen()))) return;   // это говорило само приложение или сейчас не наш ход
    const cmd=o.onCommand&&vxCommand(heard);
    if(cmd){ if(cmd==='stop') setHandsFree(false); else o.onCommand(cmd); return; }
    if(!o.canMove()) return;
    const d=vxDecide(o.g(),alts);
    if(d.kind==='illegal'){ o.onError(nota(d.text)); return; }
    if(d.kind==='one'){ inp.value=nota(d.move.san); doMove(d.move); return; }
    if(d.kind==='choose'){
      o.setStatus(t('Услышал: «{a}». Какой ход?',{a:heard}));
      $('#choices').innerHTML=d.moves.map((m,i)=>`<button class="btn" data-vi="${i}">${nota(m.san)}</button>`).join('');
      $('#choices').querySelectorAll('button').forEach(b=>{ b.onclick=()=>doMove(d.moves[+b.dataset.vi]); });
      speak(tv('Какой ход?')+' '+d.moves.map(m=>sanSpeech(m.san)).join(', '),true);
      return;
    }
    o.setStatus(t('Услышал: «{a}». Не понял ход.',{a:heard}));
    if(handsFree) speak(tv('Не понял, повтори'),true);
  }
  function listen(){
    if(!SR||recOn||!alive) return;
    rec=new SR(); rec.lang=VL==='en'?'en-US':'ru-RU'; rec.interimResults=false; rec.maxAlternatives=8; rec.continuous=false; vxSetup(rec);
    rec.onstart=()=>{recOn=true;$('#mic')&&$('#mic').classList.add('on'); if(!handsFree) o.setStatus(t('Слушаю… Скажи, например: «конь эф три»'));};
    rec.onend=()=>{ recOn=false; const m=$('#mic'); if(m) m.classList.toggle('on',handsFree); if(handsFree&&alive) relisten(); };
    rec.onerror=e=>{
      if(e.error==='not-allowed'||e.error==='service-not-allowed'){ setHandsFree(false); o.setStatus(t('Нет доступа к микрофону — разреши в настройках браузера')); }
      else if(e.error==='network'||e.error==='language-not-supported'){ setHandsFree(false); o.setStatus(VLOCAL.state==='downloadable'?t('Без интернета голос заработает, если скачать его в Настройках → «Голос без интернета».'):t('Распознавание голоса в этом браузере работает только с интернетом. Без сети вводи ходы кнопками или текстом.')); }
      else if(e.error==='no-speech'||e.error==='aborted'){ if(!handsFree) o.setStatus(t('Не расслышал, попробуй ещё раз')); }
      else { setHandsFree(false); o.setStatus(e.error==='audio-capture'?t('Микрофон занят другим приложением.'):t('Не расслышал, попробуй ещё раз')); }
    };
    rec.onresult=e=>voiceAlts([...e.results[0]].map(a=>a.transcript));
    try{ rec.start(); }catch(e){ recOn=false; o.setStatus(t('Микрофон недоступен')); }
  }
  // в режиме «без рук» слушаем снова, когда приложение договорило (иначе распознаватель слышит сам себя)
  function relisten(){
    if(!handsFree||!alive) return;
    if(ttsBusy()||(o.canListen&&!o.canListen())){ setTimeout(relisten,250); return; }
    setTimeout(()=>{ if(handsFree&&alive&&!recOn&&!ttsBusy()) listen(); else if(handsFree&&alive&&!recOn) relisten(); },250);
  }
  function setHandsFree(onOff){
    handsFree=!!onOff&&!!SR; const b=$('#hf'); if(b) b.classList.toggle('on',handsFree);
    const m=$('#mic'); if(m) m.classList.toggle('on',handsFree);
    if(handsFree){ o.setStatus(t('Режим «без рук»: говори ход или команду — «повтори», «позиция», «ходы», «подсмотреть», «сдаюсь», «стоп».')); if(S.settings.voiceLocal&&!VLOCAL.checked) vxLocalCheck().then(relisten); else relisten(); }
    else { try{ rec&&rec.abort(); }catch(e){ /* уже остановлен */ } }
  }
  on('mic','click',()=>{
    if(!SR) return;
    if(handsFree){ setHandsFree(false); return; }
    if(recOn){ try{rec.stop()}catch(e){ /* уже остановлен */ } return; }
    // голос на телефоне без интернета: состояние проверяем по нажатию (после перезагрузки оно не помнится)
    if(S.settings.voiceLocal&&!VLOCAL.checked) vxLocalCheck().then(listen); else listen();
  });
  cleanups.push(()=>{ alive=false; handsFree=false; try{rec&&rec.abort()}catch(e){ /* уже закрыт */ } });
  return {submit, kpReset, setHandsFree, handsFree:()=>handsFree, hasVoice:!!SR};
}

/* ============================== слепые задачи: мат в 1 ============================== */
const MATE_SETS=[['q'],['r','r'],['q','n'],['r','b'],['q','b'],['r','n'],['q','r'],['r','r','b'],['q','n','b'],['b','b','n']];
function genMate(level){
  for(let tries=0;tries<800;tries++){
    const g=new Chess(); g.clear(); const used=new Set();
    const put=(p,s)=>{ if(used.has(s)) return false; if(p.type==='p'&&(s[1]==='1'||s[1]==='8')) return false; if(!g.put(p,s)) return false; used.add(s); return true; };
    const edge=ALL_SQ.filter(s=>s[1]==='8'||s[0]==='a'||s[0]==='h'||(s[1]==='1'&&Math.random()<0.2));
    const bk=pick(edge); put({type:'k',color:'b'},bk);
    let wk, guard=0; do{ wk=pick(ALL_SQ); guard++; }while(guard<200&&(kdist(wk,bk)<2||(Math.random()<0.6&&kdist(wk,bk)>3))); put({type:'k',color:'w'},wk);
    for(const ty of pick(MATE_SETS.slice(0,Math.min(MATE_SETS.length,3+level)))){ let i=0; while(i++<50&&!put({type:ty,color:'w'},pick(ALL_SQ))); }
    const extra=Math.min(6,level-1+rnd(2));
    for(let i=0;i<extra;i++){ const near=ALL_SQ.filter(s=>!used.has(s)&&kdist(s,bk)<=2&&s[1]!=='1'&&s[1]!=='8'); if(near.length) put({type:Math.random()<0.65?'p':pick(['n','b','r']),color:'b'},pick(near)); }
    if(level>3&&Math.random()<0.6){ const fr=ALL_SQ.filter(x=>!used.has(x)&&x[1]>'1'&&x[1]<'8'); if(fr.length) put({type:'p',color:'w'},pick(fr)); }
    const board=g.fen().split(' ')[0];
    if(new Chess(board+' b - - 0 1').in_check()) continue;
    const gw=new Chess(board+' w - - 0 1'); if(gw.in_check()||gw.game_over()) continue;
    const mates=[];
    for(const m of gw.moves({verbose:true})){ gw.move(m); if(gw.in_checkmate()) mates.push(m.san); gw.undo(); if(mates.length>2) break; }
    if(mates.length>=1&&mates.length<=2) return {fen:board+' w - - 0 1', mates};
  }
  return null;
}
function pieceListHTML(g,color){
  const order='kqrbnp'; const items=[];
  for(const s of ALL_SQ){ const p=g.get(s); if(p&&p.color===color) items.push([order.indexOf(p.type),s,p]); }
  items.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1]));
  return items.map(([,s,p])=>p.type==='p'?s:nota(p.type.toUpperCase()+s)).join(', ');
}
function pieceListSpeech(g,color){
  const items=[]; for(const s of ALL_SQ){ const p=g.get(s); if(p&&p.color===color) items.push((p.type==='p'?PNAME[VL].p:PNAME[VL][p.type])+' '+sqSpeech(s)); }
  return items.join(', ');
}
/* ============================== слепые задачи: мат в 2 (готовый набор src/mate2.js) ============================== */
function pickMate2(level){
  let idx=MATE2.map((r,i)=>r[2]===level?i:-1).filter(i=>i>=0);
  const fresh=idx.filter(i=>!S.m2seen.includes(i));
  if(!fresh.length) S.m2seen=S.m2seen.filter(i=>MATE2[i][2]!==level); else idx=fresh;
  if(!idx.length) return null;
  const i=pick(idx); return {idx:i, fen:MATE2[i][0]+' w - - 0 1', key:MATE2[i][1], mates:[MATE2[i][1]]};
}
/* Главная линия для показа решения: ключ, самая упорная защита, мат */
function mate2Line(fen,key){
  const g=new Chess(fen); const out=[]; const k=g.move(key); if(!k) return [key]; out.push(k.san);
  if(g.in_checkmate()) return out;
  const r=toughestReply(g,()=>0); if(!r) return out; g.move(r); out.push(r.san);
  const m=mateIn1(g)[0]; if(m) out.push(m.san);
  return out;
}
function lineText(sans){ return sans.map((x,i)=>i%2===0?`${1+i/2}. ${nota(x)}`:nota(x)).join(' '); }

function startPuzzle(){
  const kind=S.settings.pzKind===2?2:1;
  const lvlKey=kind===2?'puzzle2':'puzzle'; const lvl=S.levels[lvlKey];
  const pz=kind===2?pickMate2(lvl):genMate(lvl);
  const kindSeg=`<div class="seg" id="pk" style="margin-bottom:10px">${[[1,'Мат в 1 ход'],[2,'Мат в 2 хода'],[3,'По темам']].map(([k,x])=>`<button data-k="${k}" class="${kind===k?'on':''}">${t(x)}</button>`).join('')}</div>`;
  let abandon=()=>{};
  const bindKind=()=>$$('#pk button').forEach(b=>{ b.onclick=()=>{ if(+b.dataset.k===kind) return; abandon(); if(+b.dataset.k===3){ if(S.settings.pzView==='full'||S.settings.pzView==='empty') S.settings.pzView='list'; save(); catalogScreen('tactics'); return; } S.settings.pzKind=+b.dataset.k; save(); startPuzzle(); }; });
  if(!pz){ screen(`<div class="col">${topBar(t('Слепые задачи'))}${kindSeg}<p>${t('Не получилось подобрать задачу. Попробуй ещё раз.')}</p><button class="btn primary wide" id="again">${t('Ещё раз')}</button></div>`); bindBack(); bindKind(); on('again','click',startPuzzle); return; }
  const g=new Chess(pz.fen); let peeks=0, tries=0, done=false, phase=1; const line=[];
  // ушёл в другой вид задач после попыток или подсмотра — задача считается нерешённой (иначе пропуск бесплатный)
  abandon=()=>{ if(done||(!tries&&!peeks)) return; done=true; S.puzzles.tried++; recAcc('puzzle',false); S.levels[lvlKey]=Math.max(1,lvl-1); if(kind===2) S.m2seen=S.m2seen.filter(i=>i!==pz.idx).concat(pz.idx).slice(-200); save(); };
  window.__vs.puzzle=pz; window.__vs.pzGame=g;
  screen(`<div class="col">${topBar(t('Слепые задачи'),`<span class="pill">${t('уровень {n}',{n:lvl})}</span>`)}
    ${kindSeg}
    <p class="muted">${kind===2?t('Расставь фигуры в голове. Белые начинают и ставят мат в 2 хода: найди первый ход — за чёрных ответит приложение.'):t('Расставь фигуры в голове. Белые начинают и ставят мат в 1 ход.')}</p>
    <div class="card plist"><div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div></div>
    <div class="card pzline" id="pzline" hidden></div>
    <div id="pzv"><div class="hidden-board slim">${t('Доска спрятана.')}<br>${t('Представь позицию.')}</div></div>
    <div class="status" id="status" aria-live="polite">${kind===2?t('Первый ход: после него мат неизбежен'):t('Твой ход: найди мат')}</div>
    ${moveInputHTML()}
    <div class="tools"><button class="btn sm" id="peek">👁 ${t('Подсмотреть (3 с)')}</button><button class="btn sm" id="rep">🔁 ${t('Прочитать позицию')}</button><button class="btn sm ghost" id="skip" style="grid-column:span 2">${t('Показать решение')}</button></div></div>`);
  bindBack(); bindKind();
  const setStatus=x=>{ $('#status').textContent=x; };
  const showLine=()=>{ const el=$('#pzline'); el.hidden=!line.length; el.textContent=line.length?t('Ходы: {m}',{m:lineText(line)}):''; };
  const readOut=()=>speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+(kind===2&&phase===1?tv('Мат в два хода.'):tv('Мат в один ход.')),true);
  if(S.settings.voice) later(readOut,300);
  function finish(ok,mv){
    done=true; S.puzzles.tried++; recAcc('puzzle',ok);
    if(ok){ S.puzzles.solved++; S.levels[lvlKey]=Math.min(8,lvl+(tries===0&&peeks===0?1:0)); if(kind===1) S.best.puzzle=Math.max(S.best.puzzle||0,lvl); }
    else S.levels[lvlKey]=Math.max(1,lvl-1);
    if(kind===2) S.m2seen=S.m2seen.filter(i=>i!==pz.idx).concat(pz.idx).slice(-200);
    logDone('puzzle');
    const hl={}; if(mv){ hl[mv.from]='last'; hl[mv.to]='last'; }
    $('#pzv').innerHTML=boardHTML({get:getterFromGame(g),hl});
    // решение — от того, что уже сыграно на доске (ответ чёрных случайный из равных), иначе — главная линия
    const solLine=kind!==2?null:phase===2?line.concat(mateIn1(g).slice(0,1).map(m=>m.san)):mate2Line(pz.fen,pz.key);
    const sol=kind===2?lineText(solLine):pz.mates.map(nota).join(t(' или '));
    if(ok&&kind===2){ line.push(mv.san); showLine(); }
    setStatus(ok?t('Мат! Решено.')+(peeks?' '+t('Подсмотров: {n}',{n:peeks}):''):t('Решение: {m}',{m:sol}));
    speak(ok?tv('Мат!'):tv('Решение: ')+(kind===2?solLine.map(x=>sanSpeechIn(VL,x)).join(', '):sanSpeechIn(VL,pz.mates[0])));
    $('#kp').style.display='none'; $('.inputrow').style.display='none'; $('.tools').style.display='none';
    $('#pzv').insertAdjacentHTML('afterend',`<div class="row" style="margin-top:10px"><button class="btn primary wide" id="again">${t('Следующая задача')}</button><button class="btn wide" id="hm">${t('Домой')}</button></div>`);
    on('again','click',startPuzzle); on('hm','click',home);
  }
  function miss(text,say){ tries++; setStatus(text); speak(say); if(tries>=3) finish(false,null); }
  bindMoveInput({
    g:()=>g, canMove:()=>!done, setStatus,
    onError:x=>miss(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:x}),tv('Такого хода нет')),
    onMove:mv=>{
      const res=g.move({from:mv.from,to:mv.to,promotion:mv.promotion||'q'});
      if(!res){ miss(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:nota(mv.san)}),tv('Такого хода нет')); return; }
      if(g.in_checkmate()){ finish(true,res); return; }
      if(kind===2&&phase===1&&forcedMateAfter(g)){
        const r=toughestReply(g); g.move(r); line.push(res.san,r.san); phase=2; showLine();
        $('.plist').innerHTML=`<div><span class="muted">${t('Белые')}:</span> <b>${pieceListHTML(g,'w')}</b></div><div><span class="muted">${t('Чёрные')}:</span> <b>${pieceListHTML(g,'b')}</b></div>`;
        setStatus(t('Верно! Чёрные ответили {m}. Теперь мат в 1 ход.',{m:nota(r.san)}));
        speak(tv('Верно. Чёрные: ')+sanSpeechIn(VL,r.san)+'. '+tv('Мат в один ход.'));
        return;
      }
      g.undo();
      if(kind===2&&phase===1) miss(t('Ход {m} возможен, но у чёрных есть защита. Ищи ход сильнее.',{m:nota(res.san)}),tv('Есть защита'));
      else miss(t('Ход {m} возможен, но это не мат. Попробуй ещё.',{m:nota(res.san)}),tv('Не мат'));
    }
  });
  on('peek','click',()=>{
    if(done) return; peeks++;
    const ov=overlay(`<div class="muted">${t('Подсмотр')} · ${peeks}</div>${boardHTML({get:getterFromGame(g)})}<div class="muted small">${t('Запоминай, через 3 секунды скроется')}</div>`);
    setTimeout(()=>ov.remove(),3000); ov.onclick=()=>ov.remove();
  });
  on('rep','click',readOut);
  on('skip','click',()=>{ if(!done) finish(false,null); });
}

/* ============================== игра вслепую ============================== */
const MODES=[['full','Доска видна'],['empty','Пустая доска'],['list','Только ходы'],['blind','Полностью вслепую']];
const MODE_HINTS={full:'Разминка: фигуры видны, но ходы вводишь словами — привыкаешь к записи.',empty:'Сетка и координаты видны, фигур нет. Лучший старт для слепой игры.',list:'Доски нет, только запись партии. Позицию держишь в голове.',blind:'Ничего, кроме последнего хода соперника. Как настоящая слепая партия.'};
function gameSetup(){
  const st=S.settings;
  screen(`<div class="col">${topBar(t('Партия вслепую'))}
    ${S.cur?`<div class="card resume"><div><b>${t('Незаконченная партия')}</b><div class="muted small">${`${Math.ceil(S.cur.sans.length/2)} ${pl(Math.ceil(S.cur.sans.length/2),'ход|хода|ходов')} · ${t('уровень {n}',{n:S.cur.lvl})}`}</div></div><button class="btn primary" id="resume">${t('Продолжить')}</button></div>`:''}
    <p class="muted">${t('Играй с движком, не глядя на фигуры. Ходы вводи голосом, текстом (Кf3, e4, 0-0) или кнопками.')}</p>
    <h3>${t('Что видно')}</h3><div class="seg" id="md">${MODES.map(([k,x])=>`<button data-k="${k}" class="${st.mode===k?'on':''}">${t(x)}</button>`).join('')}</div>
    <p class="muted small" id="mdh"></p>
    <h3>${t('Сила соперника')}</h3><div class="seg" id="lv">${LEVELS.map(L=>`<button data-l="${L.n}" class="${st.level===L.n?'on':''}">${L.n}</button>`).join('')}</div>
    <p class="muted small" id="lvh"></p>
    <h3>${t('Цвет')}</h3><div class="seg" id="cl">${[['w','Белые'],['b','Чёрные'],['r','Случайно']].map(([k,x])=>`<button data-c="${k}" class="${st.color===k?'on':''}">${t(x)}</button>`).join('')}</div>
    <div style="height:16px"></div><button class="btn primary wide" id="start">${S.cur?t('Новая партия'):t('Начать партию')}</button>
    <p class="muted small" style="margin-top:12px">${t('Партий: {p} · побед {w} · ничьих {d} · поражений {l}',{p:S.games.played,w:S.games.won,d:S.games.drawn,l:S.games.lost})}</p></div>`);
  bindBack();
  const upd=()=>{ $('#mdh').textContent=t(MODE_HINTS[st.mode]); const L=LEVELS[st.level-1]; $('#lvh').textContent=`${t(L.name)}${L.kind==='sf'?' — '+t('Stockfish, уровень {s} из 20',{s:L.skill}):' — '+t('встроенный движок')}`; };
  upd();
  $$('#md button').forEach(b=>{ b.onclick=()=>{st.mode=b.dataset.k;save();$$('#md button').forEach(x=>x.classList.toggle('on',x===b));upd();}; });
  $$('#lv button').forEach(b=>{ b.onclick=()=>{st.level=+b.dataset.l;save();$$('#lv button').forEach(x=>x.classList.toggle('on',x===b));upd(); if(LEVELS[st.level-1].kind==='sf') Engine.init();}; });
  $$('#cl button').forEach(b=>{ b.onclick=()=>{st.color=b.dataset.c;save();$$('#cl button').forEach(x=>x.classList.toggle('on',x===b));}; });
  if(LEVELS[st.level-1].kind==='sf') Engine.init();
  on('start','click',()=>{ if(S.cur) askConfirm(t('Начать новую? Незаконченная партия засчитается как поражение.'),t('Начать'),()=>{ countGame('lost'); S.cur=null; save(); startGame(null); }); else startGame(null); });
  on('resume','click',()=>startGame(S.cur));
}
function countGame(res,mode){ S.games.played++; S.games[res]++; if(res==='won'&&mode&&['full','empty','list','blind'].includes(mode)){ S.games.wonBy=S.games.wonBy||{}; S.games.wonBy[mode]=(S.games.wonBy[mode]||0)+1; } recAcc('game',res==='won'); logDone('game'); }
function startGame(resume){
  const st=S.settings;
  const g=new Chess();
  let me, lvl, mode, peeks=0, errors=0, asked=0, askedOk=0;
  if(resume){
    me=resume.me; lvl=resume.lvl; mode=resume.mode; peeks=resume.peeks; errors=resume.errors; asked=resume.asked; askedOk=resume.askedOk;
    for(const s of resume.sans){ if(!g.move(s)) break; }
  } else { me=st.color==='r'?(Math.random()<.5?'w':'b'):st.color; lvl=st.level; mode=st.mode; }
  let busy=false, over=false, alive=true, resignAsk=0;
  if(LEVELS[lvl-1].kind==='sf') Engine.init();
  function persist(){ if(over) return; S.cur={sans:g.history(), me, lvl, mode, peeks, errors, asked, askedOk}; save(); }
  screen(`<div class="top"><button class="back" id="back">← ${t('Выйти')}</button><div class="spacer"></div><span class="pill" id="info"></span></div>
    <div class="gwrap"><div class="gleft"><div id="view"></div></div>
    <div class="gright">
    <div class="status" id="status" aria-live="polite"></div>
    ${moveInputHTML()}
    <div class="tools">
      <button class="btn sm" id="peek">👁 ${t('Подсмотреть (3 с)')}</button>
      <button class="btn sm" id="ask">❓ ${t('Проверь меня')}</button>
      <button class="btn sm" id="rep">🔁 ${t('Повторить ход')}</button>
      <button class="btn sm" id="vis">${t('Вид')}: <span id="vn"></span></button>
      <button class="btn sm" id="hf">🎙 ${t('Без рук')}</button>
      <button class="btn sm bad" id="resign">${t('Сдаться')}</button>
    </div></div></div>`,'wide');
  on('back','click',()=>{ persist(); if(!over&&g.history().length) toast(t('Партия сохранена — продолжишь с главной')); home(); });
  cleanups.push(()=>{ alive=false; });
  function info(){ $('#info').textContent=`${me==='w'?t('Вы белыми'):t('Вы чёрными')} · ${t('ур.')} ${lvl} · 👁 ${peeks} · ✗ ${errors}`; $('#vn').textContent=t(MODES.find(m=>m[0]===mode)[1]); }
  function lastOpp(){ const h=g.history({verbose:true}); for(let i=h.length-1;i>=0;i--) if(h[i].color!==me) return h[i]; return null; }
  function render(){
    const h=g.history({verbose:true}); const last=h[h.length-1];
    const hl={}; if(last){ hl[last.from]='last'; hl[last.to]='last'; }
    let v='';
    if(mode==='full') v=boardHTML({get:getterFromGame(g),flip:me==='b',hl});
    else if(mode==='empty') v=boardHTML({pieces:false,flip:me==='b'});
    if(mode!=='blind'){
      const ml=h.map((m,k)=>(k%2===0?`<span class="n">${k/2+1}.</span>`:'')+`<span class="m">${nota(m.san)}</span>`).join(' ');
      v+=`<div class="movelist" id="ml">${ml||`<span class="muted">${t('Ходов пока нет')}</span>`}</div>`;
    }
    const lo=lastOpp();
    v+=`<div class="lastmove" aria-live="polite">${lo?nota(lo.san):(g.turn()===me?t('Ваш ход'):'…')}</div>`;
    $('#view').innerHTML=v; const ml=$('#ml'); if(ml) ml.scrollTop=ml.scrollHeight; info();
  }
  function setStatus(x){ $('#status').textContent=x; }
  function checkEnd(){
    if(!g.game_over()) return false;
    let res, why;
    if(g.in_checkmate()){ res=g.turn()===me?'lost':'won'; why=t('Мат'); }
    else { res='drawn'; why=g.in_stalemate()?t('Пат'):g.in_threefold_repetition()?t('Троекратное повторение'):g.insufficient_material()?t('Недостаточно материала'):t('Ничья по правилу 50 ходов'); }
    finishGame(res,why); return true;
  }
  async function engineTurn(){
    busy=true; setStatus(t('Соперник думает…'));
    const m=await engineMove(g,lvl); if(over||!alive) return;
    let mv=m&&g.move(m);
    if(!mv){ const b=await Builtin.move(g.fen(),2,20); if(over||!alive) return; mv=b&&g.move({from:b.from,to:b.to,promotion:b.promotion||'q'}); } // запоздалый ответ Stockfish от прошлой позиции
    busy=false;
    if(!mv){ setStatus(t('Ошибка движка — сделай ход ещё раз или начни новую партию')); return; }
    persist(); render(); speak(sanSpeech(mv.san),input.handsFree());
    if(!checkEnd()) setStatus(g.in_check()?t('Вам шах! Ваш ход'):t('Ваш ход'));
  }
  const input=bindMoveInput({
    g:()=>g,
    canMove:()=>{ if(busy||over) return false; if(g.turn()!==me){ setStatus(t('Сейчас ход соперника')); return false; } return true; },
    setStatus,
    onError:x=>{
      errors++; info(); persist(); tgHaptic('bad'); try{navigator.vibrate&&navigator.vibrate(80)}catch(e){ /* нет вибро */ }
      const vw=$('#view'); vw.classList.remove('flash-bad'); void vw.offsetWidth; vw.classList.add('flash-bad');
      setStatus(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:x})); speak(tv('Такого хода нет'));
    },
    onMove:mv=>{
      const res=g.move({from:mv.from,to:mv.to,promotion:mv.promotion||'q'});
      if(!res) return;
      persist(); render();
      if(!checkEnd()) engineTurn();
    },
    canListen:()=>!busy&&!over&&g.turn()===me,
    onCommand:cmd=>{
      if(cmd==='repeat'){ const lo=lastOpp(); speak(lo?sanSpeech(lo.san):tv('Соперник ещё не ходил'),true); }
      else if(cmd==='position') speak(tv('Белые')+': '+pieceListSpeech(g,'w')+'. '+tv('Чёрные')+': '+pieceListSpeech(g,'b'),true);
      else if(cmd==='moves'){ const h=g.history(); speak(h.length?h.slice(-6).map(sanSpeech).join(', '):tv('Ходов пока нет'),true); }
      else if(cmd==='peek') $('#peek').click();
      else if(cmd==='resign'){ if(over) return;
        if(Date.now()-resignAsk<10000){ input.setHandsFree(false); finishGame('lost',t('Вы сдались')); }
        else { resignAsk=Date.now(); speak(tv('Точно сдаёшься? Скажи «сдаюсь» ещё раз.'),true); setStatus(t('Точно сдаёшься? Скажи «сдаюсь» ещё раз.')); } }
    }
  });
  if(!input.hasVoice) $('#hf').style.display='none';
  on('hf','click',()=>input.setHandsFree(!input.handsFree()));
  on('peek','click',()=>{
    if(over) return; peeks++; info(); persist();
    const ov=overlay(`<div class="muted">${t('Подсмотр')} · ${peeks}</div>${boardHTML({get:getterFromGame(g),flip:me==='b'})}<div class="muted small">${t('Запоминай, через 3 секунды скроется')}</div>`);
    setTimeout(()=>ov.remove(),3000); ov.onclick=()=>ov.remove();
  });
  on('rep','click',()=>{ const lo=lastOpp(); if(lo) speak(sanSpeech(lo.san),true); else setStatus(t('Соперник ещё не ходил')); });
  on('vis','click',()=>{ const i=MODES.findIndex(m=>m[0]===mode); mode=MODES[(i+1)%MODES.length][0]; persist(); render(); });
  on('ask','click',()=>{
    if(over||busy) return;
    const get=getterFromGame(g); const h=g.history({verbose:true});
    const q=Math.random()<0.5?qWhatOn(get,h.slice(-4).flatMap(m=>[m.to,m.from])):(qWhere(get,h.map(m=>m.to))||qWhatOn(get));
    const ov=overlay(`<div class="card dlg wide"><div class="prompt">${q.html}</div><div class="opts">${q.opts.map(([v,x])=>`<button class="btn" data-v="${esc(v)}">${esc(x)}</button>`).join('')}</div><div class="fb" id="afb"></div></div>`);
    ov.querySelectorAll('.opts .btn').forEach(b=>{ b.onclick=()=>{
      asked++; const ok=b.dataset.v===q.answer; if(ok) askedOk++; persist();
      ov.querySelectorAll('.opts .btn').forEach(x=>{x.disabled=true; if(x.dataset.v===q.answer) x.classList.add('ok');}); if(!ok) b.classList.add('bad');
      const fb=ov.querySelector('#afb'); fb.className='fb '+(ok?'ok':'bad'); fb.textContent=ok?t('Верно — картинка в голове точная'):q.explain;
      setTimeout(()=>ov.remove(), ok?900:2200);
    }; });
  });
  on('resign','click',()=>{ if(over) return; askConfirm(t('Сдаться?'),t('Сдаться'),()=>finishGame('lost',t('Вы сдались'))); });
  function finishGame(res,why){
    over=true; busy=false; S.cur=null; countGame(res,peeks===0?mode:'full'); save();
    const titles={won:t('Победа!'),drawn:t('Ничья'),lost:t('Поражение')};
    speak(tv({won:'Победа!',drawn:'Ничья',lost:'Поражение'}[res]));
    const meName=t('Я'), engName=t('Движок, ур. {l}',{l:lvl});
    g.header('Event',t('Вслепую — тренировка'),'Site','https://chess.fitxperts.online','Date',today().replace(/-/g,'.'),'White',me==='w'?meName:engName,'Black',me==='b'?meName:engName,'Result',res==='drawn'?'1/2-1/2':((res==='won')===(me==='w')?'1-0':'0-1'));
    const h=g.history({verbose:true}); const last=h[h.length-1]; const hl={}; if(last){hl[last.from]='last';hl[last.to]='last';}
    const pgn=g.pgn();
    screen(`<div class="col">${topBar(titles[res])}<p class="muted">${why} · ${Math.ceil(h.length/2)} ${pl(Math.ceil(h.length/2),'ход|хода|ходов')} · ${t('режим «{m}»',{m:t(MODES.find(m=>m[0]===mode)[1])})}</p>
      ${boardHTML({get:getterFromGame(g),flip:me==='b',hl})}
      <div class="stats"><div class="stat"><b>${peeks}</b><span>${t('подсмотров')}</span></div><div class="stat"><b>${errors}</b><span>${t('невозможных ходов')}</span></div><div class="stat"><b>${asked?askedOk+'/'+asked:'—'}</b><span>${t('проверок')}</span></div></div>
      <p class="muted small">${peeks===0&&errors===0?t('Чистая слепая партия. Попробуй режим сложнее или соперника сильнее.'):t('Цель — партия без подсмотров и невозможных ходов. Каждый ✗ — место, где картинка в голове разошлась с доской.')}</p>
      <h3>${t('Запись (PGN)')}</h3><textarea class="pgn" readonly aria-label="PGN">${esc(pgn)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm wide" id="cp">${t('Скопировать PGN')}</button><button class="btn sm wide" id="sh">↗ ${t('Поделиться')}</button></div>
      <div class="row" style="margin-top:10px"><button class="btn primary wide" id="again">${t('Новая партия')}</button><button class="btn wide" id="hm">${t('Домой')}</button></div>
      <button class="linkbtn" id="toan">${t('Разобрать на доске анализа')}</button></div>`);
    bindBack(); on('again','click',gameSetup); on('hm','click',home);
    on('toan','click',()=>analysisScreen(new Chess().fen(),h.map(m=>m.san)));
    on('cp','click',async()=>{ try{ await navigator.clipboard.writeText(pgn); toast(t('PGN скопирован')); }catch(e){ $('textarea.pgn').select(); toast(t('Выдели и скопируй вручную')); } });
    on('sh','click',()=>share(t('Сыграл вслепую против движка уровня {l}: {r}, {p} подсмотров.',{l:lvl,r:titles[res],p:peeks})));
  }
  render();
  if(g.game_over()){ checkEnd(); return; }
  if(g.turn()!==me){ engineTurn(); } else { setStatus(resume?t('Партия продолжается. Ваш ход'):t('Ваш ход')); speak(resume?tv('Ваш ход'):(me==='w'?tv('Вы играете белыми. Ваш ход'):tv('Ваш ход'))); }
  persist();
}

/* ============================== прогресс ============================== */
const STEPS=[
  {k:'coords', t:'Координаты', d:'Найди поле на доске за секунду.', run:startCoords, best:()=>S.best.coords?t('рекорд {n}',{n:S.best.coords}):''},
  {k:'color', t:'Цвет поля', d:'Знать каждое поле без доски.', run:()=>startSprint('color'), best:()=>S.best.color?t('рекорд {n}',{n:S.best.color}):''},
  {k:'diag', t:'Диагонали', d:'Видеть линии слонов и ферзя.', run:()=>startSprint('diag'), best:()=>S.best.diag?t('рекорд {n}',{n:S.best.diag}):''},
  {k:'knight', t:'Маршрут коня', d:'Считать прыжки коня в уме.', run:()=>startSprint('knight'), best:()=>S.best.knight?t('рекорд {n}',{n:S.best.knight}):''},
  {k:'attack', t:'Бьёт ли фигура', d:'Линии ударов и преграды.', run:()=>startSprint('attack'), best:()=>S.best.attack?t('рекорд {n}',{n:S.best.attack}):''},
  {k:'memory', t:'Запомни позицию', d:'Увидел — запомнил — ответил.', run:startMemory, best:()=>t('уровень {n}',{n:S.levels.memory})},
  {k:'mental', t:'Партия в уме', d:'Слушаешь ходы дебюта и ведёшь позицию.', run:startMental, best:()=>t('{n} полух.',{n:S.levels.mental})},
  {k:'puzzle', t:'Слепые задачи', d:'Позиция словами — найди мат.', run:startPuzzle, best:()=>S.puzzles.solved?t('решено {n}',{n:S.puzzles.solved}):''},
  {k:'game', t:'Партия вслепую', d:'Игра с движком без доски, голосом.', run:gameSetup, best:()=>S.games.played?t('{w}/{p} побед',{w:S.games.won,p:S.games.played}):''},
];
function progressScreen(){
  const rows=STEPS.filter(s=>s.k!=='game').concat([{k:'cat',t:'Задачи по темам'},{k:'storm',t:'Штурм'}]).map(s=>{ const a=S.acc[s.k]; const n=a?a[0]+a[1]:0; const pct=n?Math.round(a[0]*100/n):null;
    return `<div class="prow"><span>${t(s.t)}</span><div class="pbar" role="img" aria-label="${pct===null?'—':pct+'%'}"><i style="width:${pct||0}%"></i></div><b>${pct===null?'—':pct+'%'}</b><span class="muted small">${n?n:''}</span></div>`; }).join('');
  const days=[]; const d=new Date(); d.setDate(d.getDate()-13);
  for(let i=0;i<14;i++){ const k=dayKey(d); days.push([k,Object.values(S.log[k]||{}).reduce((a,b)=>a+b,0)]); d.setDate(d.getDate()+1); }
  const mx=Math.max(1,...days.map(x=>x[1]));
  const bars=days.map(([k,n])=>`<div class="dbar" title="${k}: ${n}"><i style="height:${Math.round(n*100/mx)}%"></i><span>${+k.slice(8)}</span></div>`).join('');
  const heat={}; let any=false;
  for(const s of ALL_SQ){ const a=S.sq[s]; if(!a) continue; const n=a[0]+a[1]; if(!n) continue; any=true; const r=a[1]/n; heat[s]=r>=0.34?'heat3':r>=0.15?'heat2':r>0?'heat1':'heat0'; }
  const weak=ALL_SQ.filter(s=>S.sq[s]&&S.sq[s][1]>0).sort((a,b)=>(S.sq[b][1]/(S.sq[b][0]+S.sq[b][1]))-(S.sq[a][1]/(S.sq[a][0]+S.sq[a][1]))).slice(0,6);
  screen(`<div class="col">${topBar(t('Прогресс'))}
    <div class="stats"><div class="stat"><b>${streak()}</b><span>${pl(streak(),'день|дня|дней')} ${t('подряд')}</span></div><div class="stat"><b>${S.puzzles.solved}</b><span>${t('задач решено')}</span></div><div class="stat"><b>${S.games.won}/${S.games.played}</b><span>${t('побед в партиях')}</span></div></div>
    <div class="stats"><div class="stat"><b>★ ${S.prating}</b><span>${t('рейтинг в задачах')}</span></div><div class="stat"><b>${Object.entries(S.pz).filter(([k,v])=>v!==3&&!k.startsWith('c-')).length}</b><span>${t('задач по темам')}</span></div><div class="stat"><b>${Math.max(S.storm.b3||0,S.storm.b5||0,S.storm.b0||0)}</b><span>${t('рекорд штурма')}</span></div></div>
    <h3>${t('Точность по упражнениям')}</h3><div class="card">${rows}</div>
    <h3>${t('Последние 14 дней')}</h3><div class="card"><div class="days">${bars}</div></div>
    <h3>${t('Карта слабых полей')}</h3>
    ${any?`${boardHTML({pieces:false,hl:heat,small:true})}<p class="muted small center">${t('Красные поля — где чаще ошибаешься в координатах и цвете поля. Они выпадают в заданиях чаще, пока не исправишь.')}</p>${weak.length?`<p class="center">${t('Слабее всего')}: <b>${weak.join(', ')}</b></p>`:''}`:`<div class="card empty">${t('Пока пусто. Пройди «Координаты» или «Цвет поля» — здесь появится карта полей, где ты ошибаешься.')}<button class="btn primary wide" id="go1" style="margin-top:10px">${t('Пройти «Координаты»')}</button></div>`}
  </div>`);
  bindBack(); on('go1','click',startCoords);
}

/* ============================== настройки ============================== */
function settingsScreen(){
  const st=S.settings;
  const seg=(id,items,cur)=>`<div class="seg" id="${id}">${items.map(([v,x])=>`<button data-v="${v}" class="${String(cur)===String(v)?'on':''}">${x}</button>`).join('')}</div>`;
  screen(`<div class="col">${topBar(t('Настройки'))}
    <div class="card">
      <div class="field"><div class="fl">${t('Язык интерфейса')}</div>${seg('s_lang',LANGS,LANG)}</div>
      <div class="field"><div class="fl">${t('Язык голоса')}</div>${seg('s_vl',[['ru','Русский'],['en','English']],VL)}<div class="muted small">${t('На этом языке звучат ходы и принимается голосовой ввод.')}</div></div>
      <div class="field"><div class="fl">${t('Нотация')}</div>${seg('s_not',[['ru',t('Русская (Кf3)')],['en',t('Английская (Nf3)')]],notation())}</div>
      <div class="field"><div class="fl">${t('Скорость речи')}</div>${seg('s_rate',[[0.8,'0.8×'],[1,'1×'],[1.2,'1.2×'],[1.4,'1.4×']],st.rate)}</div>
      <label class="sw">${t('Озвучивать ходы соперника')}<input type="checkbox" id="s_voice" ${st.voice?'checked':''}></label>
      <label class="sw">${t('Озвучивать задания упражнений')}<input type="checkbox" id="s_vd" ${st.voiceDrills?'checked':''}></label>
      <button class="btn sm" id="s_test">🔊 ${t('Проверить голос')}</button>
      <div class="field" id="vloc" style="margin-top:10px"></div>
    </div>
    <h3>${t('Прогресс на другом устройстве')}</h3>
    <div class="card"><p class="muted small">${t('Прогресс хранится только в этом браузере. Сохрани файл и открой его на телефоне или компьютере.')}</p>
      <div class="row"><button class="btn sm wide" id="s_exp">⬇ ${t('Сохранить файл')}</button><button class="btn sm wide" id="s_imp">⬆ ${t('Загрузить файл')}</button></div>
      <input type="file" id="s_file" accept="application/json,.json" hidden></div>
    ${pwaSettingsHTML()}
    <div class="card"><button class="btn sm ghost wide danger" id="s_reset">${t('Сбросить прогресс')}</button></div>
    <p class="muted small center">${t('Без регистрации и рекламы. Сервер считает только обезличенные числа: сколько раз открыли тренажёр и прошли упражнения.')} <a href="/delete-data#${LANG}">${t('Как удалить данные')}</a></p></div>`);
  bindBack(); pwaBindSettings();
  const vloc=()=>{ const el=$('#vloc'); if(!el) return; const st0=VLOCAL.state;
    el.innerHTML=`<div class="fl">${t('Голос без интернета')}</div>`+(st0==='available'?`<label class="sw">${t('Распознавать ходы на телефоне, даже когда есть сеть')}<input type="checkbox" id="s_vloc" ${st.voiceLocal?'checked':''}></label><div class="muted small">✅ ${t('Голос скачан: без сети ходы распознаются на самом телефоне.')}</div>`
      :st0==='downloadable'?`<button class="btn sm wide" id="s_vdl">⬇ ${t('Скачать голос для работы без интернета')}</button>`
      :st0==='downloading'?`<div class="muted small">⏳ ${t('Скачиваю голос…')}</div>`
      :VLOCAL.checked?`<div class="muted small">${t('В этом браузере голос распознаётся только с интернетом. Без сети ходы вводятся кнопками и текстом — всё остальное работает.')}</div>`
      :`<button class="btn sm wide" id="s_vchk">🎙 ${t('Проверить, можно ли голос без интернета')}</button>`);
    on('s_vloc','change',e=>{ st.voiceLocal=e.target.checked; save(); });
    on('s_vdl','click',()=>{ vxLocalInstall().then(ok=>{ if(ok){ st.voiceLocal=true; save(); } toast(ok?t('Голос скачан — работает без интернета'):t('Не получилось скачать голос. Попробуй позже по Wi-Fi.')); vloc(); }); vloc(); }); };
  on('vloc','click',e=>{ if(e.target&&e.target.id==='s_vchk'){ vxLocalCheck().then(vloc); } });
  vloc();
  const segBind=(id,fn)=>$$(`#${id} button`).forEach(b=>{ b.onclick=()=>{ fn(b.dataset.v); }; });
  segBind('s_lang',v=>{ st.lang=v; save(); applyLang(); settingsScreen(); });
  segBind('s_vl',v=>{ st.voiceLang=v; save(); applyLang(); settingsScreen(); });
  segBind('s_not',v=>{ st.notation=v; save(); settingsScreen(); });
  segBind('s_rate',v=>{ st.rate=+v; save(); settingsScreen(); });
  on('s_voice','change',e=>{st.voice=e.target.checked;save();});
  on('s_vd','change',e=>{st.voiceDrills=e.target.checked;save();});
  on('s_test','click',()=>{ if(!hasTTS()) toast(t('Браузер не умеет говорить — попробуй Chrome или Safari')); speak(sanSpeech('Nf3')+'. '+sanSpeech('Bxc6+'),true); });
  on('s_exp','click',()=>{
    const blob=new Blob([JSON.stringify({app:'vslepuyu',v:1,state:S})],{type:'application/json'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='vslepuyu-'+today()+'.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000); toast(t('Файл сохранён'));
  });
  on('s_imp','click',()=>$('#s_file').click());
  on('s_file','change',e=>{
    const f=e.target.files&&e.target.files[0]; e.target.value=''; if(!f) return;
    if(f.size>2e6){ toast(t('Файл слишком большой для файла прогресса')); return; }
    const rd=new FileReader();
    rd.onload=()=>{
      let data=null; try{ data=JSON.parse(String(rd.result)); }catch(err){ data=null; }
      if(!isObj(data)||data.app!=='vslepuyu'||!isObj(data.state)){ toast(t('Это не файл прогресса «Вслепую»')); return; }
      askConfirm(t('Заменить текущий прогресс прогрессом из файла?'),t('Заменить'),()=>{ S=sanitizeState(data.state); save(); applyLang(); toast(t('Прогресс загружен')); home(); });
    };
    rd.onerror=()=>toast(t('Не удалось прочитать файл'));
    rd.readAsText(f);
  });
  on('s_reset','click',()=>askConfirm(t('Удалить весь прогресс?'),t('Удалить'),()=>{ try{localStorage.removeItem('vslepuyu_v1')}catch(e){ /* нечего удалять */ } S=sanitizeState(null); save(); applyLang(); home(); }));
}

/* ============================== главная ============================== */
function dailyPlan(){
  const day=new Date().getDate();
  return [day%2?'coords':'color', day%2?'knight':'diag', day%3?'attack':'memory', day%2?'mental':'puzzle', 'game'];
}
/* иконки: тонкая линия 1.8, цвет — currentColor */
const ICONS={
  chart:'<path d="M4 19h16M7 16v-5M12 16V6M17 16v-8"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2"/><circle cx="12" cy="12" r="7.2"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6M12 16.8v.2"/>',
  book:'<path d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9"/>',
  bolt:'<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  loop:'<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 0 1-13.7 5.6L4 15.4M4 20v-4.6h4.6"/>',
  bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  ear:'<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.2 2"/><path d="M10 10a2 2 0 0 1 4 0"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  reset:'<path d="M4 5v5h5"/><path d="M5.2 15a7.5 7.5 0 1 0 1.3-8.1L4 10"/>',
  flip:'<path d="M8 4v16M8 4 4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/>',
  cal:'<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  chev:'<path d="m9.5 6 6 6-6 6"/>',
  cap:'<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4V11M21.5 9v5"/>',
  scope:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
};
function ico(n){ return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||''}</svg>`; }
function helpScreen(){
  screen(`<div class="col">${topBar(t('Как тренироваться'))}<ol class="how" style="color:var(--text)">
    <li><b>${t('Каждый день понемногу.')}</b> ${t('10–15 минут ежедневно лучше двух часов раз в неделю.')}</li>
    <li><b>${t('Сначала геометрия.')}</b> ${t('Пока «координаты» и «цвет поля» не дают 90%+ точности, слепая партия будет разваливаться.')}</li>
    <li><b>${t('Проговаривай вслух.')}</b> ${t('«Конь эф три» — голос закрепляет картинку. Включи озвучку заданий в настройках.')}</li>
    <li><b>${t('Смотри со стороны белых.')}</b> ${t('Держи в голове одну и ту же ориентацию доски.')}</li>
    <li><b>${t('Сбился — прокрути заново.')}</b> ${t('Метод Колтановского: восстанавливай позицию, проигрывая ходы с начала.')}</li>
    <li><b>${t('Постепенно убирай доску:')}</b> ${t('«Доска видна» → «Пустая доска» → «Только ходы» → «Полностью вслепую».')}</li>
    <li><b>${t('Цель партии')}</b> — ${t('0 подсмотров и 0 невозможных ходов. Потом повышай силу соперника.')}</li></ol></div>`);
  bindBack();
}
/* воображаемая доска за героем: светится поле следующего шага */
function ghostBoard(glow){ let h='<div class="gboard" aria-hidden="true">'; for(let r=7;r>=0;r--) for(let f=0;f<8;f++){ const s=FILES[f]+(r+1); h+=`<i class="${(f+r)%2?'lt':''}${s===glow?' glow':''}"></i>`; } return h+'</div>'; }
function home(){
  const plan=dailyPlan(); const doneN=plan.filter(k=>doneToday(k)).length;
  const st=streak(); const fresh=!S.days.length&&!S.games.played;
  const nextK=plan.find(k=>!doneToday(k)); const nextS=nextK&&STEPS.find(x=>x.k===nextK);
  const due=reviewDue().length;
  const glow=ALL_SQ[(new Date().getDate()*7)%64];
  const stepRow=(s,i)=>`<button class="step" data-run="${s.k}"><div class="num${doneToday(s.k)?' done':''}">${i+1}</div><div class="body"><div class="t">${t(s.t)}</div></div><div class="best">${s.best()}</div><span class="chev">${ico('chev')}</span></button>`;
  let hero;
  if(fresh) hero=`<section class="night hero">${ghostBoard('e4')}<h2>${t('Шахматы без доски — в голове')}</h2>
      <div class="meta">${t('Девять шагов от поля до партии вслепую. Голосом, бесплатно.')}</div>
      <div class="row wrap"><button class="btn primary" id="start1">${t('Начать с координат')}</button><button class="btn ghostbtn" id="startg">${t('Сразу к партии')}</button></div></section>`;
  else if(S.cur) hero=`<section class="night">${ghostBoard(glow)}<h2>${t('Незаконченная партия')}</h2>
      <div class="meta">${Math.ceil(S.cur.sans.length/2)} ${pl(Math.ceil(S.cur.sans.length/2),'ход|хода|ходов')} · ${t('уровень {n}',{n:S.cur.lvl})}</div>
      <button class="btn primary" id="resume">${t('Продолжить партию')}</button></section>`;
  else hero=`<section class="night">${ghostBoard(glow)}<h2>${nextS?t(nextS.t):t('План на сегодня выполнен')}</h2>
      <div class="meta">${t('Сегодня {d} из {n}',{d:doneN,n:plan.length})} · ${st} ${pl(st,'день|дня|дней')} ${t('подряд')}</div>
      <button class="btn primary" id="next" ${nextS?`data-run="${nextS.k}"`:''}>${nextS?t('Продолжить'):t('Партия вслепую')}</button>
      <div class="today" aria-label="${t('План на сегодня')}">${plan.map(k=>`<span class="dot7${doneToday(k)?' on':''}" title="${t(STEPS.find(x=>x.k===k).t)}"></span>`).join('')}</div></section>`;
  screen(`<header class="hdr"><img class="logo" src="/icon.svg" alt="" width="40" height="40"><div class="brand"><h1 class="wm">${t('Вслепую')}</h1><div class="wm-sub">${t('Тренажёр шахмат без доски')}</div></div><div class="spacer"></div>
      <select id="lang" class="langsel" aria-label="${t('Язык интерфейса')}">${LANGS.map(([k,x])=>`<option value="${k}" ${k===LANG?'selected':''}>${k.toUpperCase()}</option>`).join('')}</select>
      <button class="icon" id="help" aria-label="${t('Как тренироваться')}" title="${t('Как тренироваться')}">${ico('help')}</button><button class="icon" id="prog" aria-label="${t('Прогресс')}" title="${t('Прогресс')}">${ico('chart')}</button><button class="icon" id="set" aria-label="${t('Настройки')}" title="${t('Настройки')}">${ico('gear')}</button></header>
    ${pwaBarHTML()}
    <div class="homegrid"><div class="hcol">
    ${hero}
    <h3>${t('Учиться и решать')}</h3>
    <div class="tiles">
      <button class="tile wide" id="learn">${ico('cap')}<span class="tt">${t('Обучение')}</span><span class="ts">${t('7 курсов: от правил до игры вслепую')}</span></button>
      <button class="tile wide" id="cat">${ico('book')}<span class="tt">${t('Задачи по темам')}</span><span class="ts">${t('5000+ задач · твой рейтинг {r}',{r:S.prating})}</span></button>
      <button class="tile gold" id="storm">${ico('bolt')}<span class="tt">${t('Штурм')}</span><span class="ts">${Math.max(S.storm.b3||0,S.storm.b5||0,S.storm.b0||0)?t('рекорд {n}',{n:Math.max(S.storm.b3||0,S.storm.b5||0,S.storm.b0||0)}):t('на скорость')}</span></button>
      <button class="tile" id="anl">${ico('scope')}<span class="tt">${t('Анализ')}</span><span class="ts">${t('своя позиция и движок')}</span></button>
      <button class="tile wide" id="rev">${ico('loop')}<span class="tt">${t('Ошибки')}</span><span class="ts">${due?t('{n} на сегодня',{n:due}):t('пока пусто')}</span></button>
    </div>
    </div><div class="hcol">
    <h3>${t('Путь к слепой игре')}</h3>
    <div class="path">${STEPS.map(stepRow).join('')}</div>
    </div></div>
    <footer class="muted small center foot">${t('Прогресс хранится в этом браузере.')} ${t('Сделано')} <a href="https://fitxperts.online" rel="noopener">Fitxperts</a>.</footer>`,'wide');
  $$('[data-run]').forEach(el=>{ el.onclick=()=>STEPS.find(s=>s.k===el.dataset.run).run(); });
  if(!nextS) on('next','click',gameSetup);
  on('lang','change',e=>{ S.settings.lang=e.target.value; save(); applyLang(); home(); });
  on('prog','click',progressScreen); on('set','click',settingsScreen); on('help','click',helpScreen);
  on('cat','click',()=>catalogScreen()); on('storm','click',stormSetup); on('rev','click',reviewScreen); on('learn','click',coursesScreen); on('anl','click',()=>analysisScreen());
  on('start1','click',startCoords); on('startg','click',gameSetup);
  on('resume','click',()=>startGame(S.cur));
  pwaBindBar();
}

/* экспорт для тестов */
window.__vs={analysisScreen,sfAnalyse,validFen,CATALOG,COURSE,COURSES,lessonItems,loadAll,seeCap,genSee,genSave,genMatePlay,genSquare,BLIND_GOALS,blindMedals,courseItems,loadSection,genStars,genCheck,starsMinMoves,pieceSteps,genTopicItems,recordPuzzle,rateResult,state:()=>S,MATE2,mate2Keys,forcedMateAfter,pickMate2,mate2Line,matchMove,normalizeTyped,parseSpoken,BOOK,builtinMove,knightBFS,attacks,Engine,genColor,genDiag,genKnight,genAttack,genMate,sanSpeech,sanSpeechIn,nota,sanitizeState,t,tr,setLang:l=>{S.settings.lang=l;applyLang();}};
tgInit();
applyLang();
if(!openFromLink()) home();
hit('open'); if(TG.on) hit('tg');
pwaInit();
