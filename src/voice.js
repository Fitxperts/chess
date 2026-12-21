/* ============================== голос → ход ==============================
   Распознаватель речи часто путает короткие названия букв: «бэ» слышит как «вэ», «цэ» — как «це» или «си»,
   «дэ» — «где», «аш» — «наш», цифры — как слова. Поэтому мы не берём первую расшифровку целиком,
   а сравниваем ВСЕ варианты распознавателя со ВСЕМИ возможными ходами в позиции и выбираем ход,
   который лучше всего совпал. Если два хода похожи одинаково — спрашиваем кнопками, какой из них. */

// звук → буква вертикали (с частыми ошибками распознавания)
const VX_FILE = Object.assign(Object.create(null), {
  'а':'a','a':'a','ай':'a','эй':'a','ей':'a','ay':'a','aa':'a','ah':'a',
  'бэ':'b','бе':'b','б':'b','би':'b','вэ':'b','ве':'b','бы':'b','b':'b','bee':'b','be':'b','bi':'b',
  'цэ':'c','це':'c','ц':'c','си':'c','с':'c','се':'c','сэ':'c','сы':'c','це-':'c','c':'c','see':'c','sea':'c','si':'c','she':'c',
  'дэ':'d','де':'d','д':'d','ди':'d','где':'d','тэ':'d','те':'d','d':'d','dee':'d','de':'d','di':'d',
  'е':'e','э':'e','йе':'e','ие':'e','и':'e','ее':'e','e':'e','ee':'e','eh':'e',
  'эф':'f','еф':'f','ф':'f','ефф':'f','эфф':'f','f':'f','ef':'f','eff':'f','if':'f',
  'жэ':'g','же':'g','ж':'g','гэ':'g','ге':'g','г':'g','джи':'g','джей':'g','g':'g','gee':'g','ji':'g','jee':'g','geez':'g',
  'аш':'h','ха':'h','х':'h','эйч':'h','наш':'h','ваш':'h','аж':'h','ош':'h','h':'h','aitch':'h','age':'h','eight-h':'h','etch':'h',
});
const VX_RANK = Object.assign(Object.create(null), {
  '1':'1','один':'1','одна':'1','одну':'1','раз':'1','первая':'1','первой':'1','one':'1','first':'1',
  '2':'2','два':'2','две':'2','второй':'2','вторая':'2','tu':'2','two':'2','second':'2',
  '3':'3','три':'3','тре':'3','третья':'3','third':'3','three':'3','tree':'3',
  '4':'4','четыре':'4','четыри':'4','четвёртая':'4','four':'4','fourth':'4',
  '5':'5','пять':'5','пяти':'5','пятая':'5','five':'5','fife':'5','fifth':'5',
  '6':'6','шесть':'6','шест':'6','шестая':'6','six':'6','sixth':'6',
  '7':'7','семь':'7','сем':'7','седьмая':'7','seven':'7','seventh':'7',
  '8':'8','восемь':'8','восем':'8','восьмая':'8','eight':'8','eighth':'8',
});
const VX_PIECE = [
  [/^(корол|king)/, 'k'], [/^(ферз|дам|queen)/, 'q'], [/^(лад|тур|rook|ruk)/, 'r'],
  [/^(слон|офицер|bishop)/, 'b'], [/^(кон|кони|лошад|knight|night|horse)/, 'n'], [/^(пешк|pawn|porn)/, 'p'],
];
// голосовые команды партии
const VX_CMD = [
  ['repeat', /^(повтор|ещё раз|еще раз|repeat|say again)/], ['position', /(позици|где фигур|расстанов|position)/],
  ['moves', /^(ходы|запись|история|moves|history)/], ['peek', /(подсмотр|покажи доск|peek|show board)/],
  ['resign', /^(сдаюсь|сдаться|resign|i resign)/], ['stop', /^(стоп|хватит|выключи микрофон|stop listening|stop)$/],
];

function vxNorm(s){
  return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"'`.,!?;:()]/g,' ')
    // «е2-е4», «e2e4», «конь f3», «ф3»: буква+цифра слитно → два слова
    .replace(/([a-hа-я])(\d)/g,'$1 $2 ').replace(/(\d)([a-hа-я])/g,'$1 $2').replace(/[-–—]/g,' ').replace(/\s+/g,' ').trim();
}
/* расшифровка → {pieces:[k,q,…], seq:[{f}|{r}…], cap, castle, promo} */
function vxParse(text){
  const x=vxNorm(text);
  const out={pieces:[], seq:[], cap:false, castle:'', promo:'', tail:'', words:x};
  if(/рокир|castl/.test(x)) out.castle=/длин|больш|ферзев|long|queen/.test(x)?'q':'k';
  if(/(^|\s)(0 0 0|o o o)(\s|$)/.test(x)) out.castle='q'; else if(!out.castle&&/(^|\s)(0 0|o o)(\s|$)/.test(x)) out.castle='k';
  let promoNext=false;
  for(const tok of x.split(' ')){
    if(!tok) continue;
    if(/^(превращ|promot|becomes|становит)/.test(tok)){ promoNext=true; continue; }
    const pc=VX_PIECE.find(([re])=>re.test(tok));
    if(pc){ if(promoNext){ out.promo=pc[1]; promoNext=false; } else if(out.seq.length&&!out.pieces.length) out.tail=pc[1]; else out.pieces.push(pc[1]); continue; }
    if(/^(бь|бер|взят|ест|съед|x|takes|captur|кушает)/.test(tok)){ out.cap=true; continue; }
    if(VX_FILE[tok]) { out.seq.push({f:VX_FILE[tok]}); continue; }
    if(VX_RANK[tok]) { out.seq.push({r:VX_RANK[tok]}); continue; }
  }
  return out;
}
/* поля из последовательности: буква+цифра, а «одинокая» буква или цифра — частичное поле */
function vxSquares(seq){
  const sq=[];
  for(let i=0;i<seq.length;i++){
    const a=seq[i], b=seq[i+1];
    if(a.f&&b&&b.r){ sq.push({f:a.f,r:b.r}); i++; }
    else if(a.f) sq.push({f:a.f});
    else if(a.r) sq.push({r:a.r});
  }
  return sq;
}
/* оценка хода по разобранной фразе. Нечёткость — только в звуках (словарь выше) и в выборе среди вариантов
   распознавателя. Сам ход должен совпасть строго: поле назначения целиком, названная фигура, поле «откуда»,
   если оно названо. Иначе null — лучше «нет такого хода», чем сделать за человека другой ход. */
function vxScore(m,p){
  if(p.castle) return (m.flags.includes(p.castle==='q'?'q':'k'))?10:null;
  const sq=vxSquares(p.seq); if(!sq.length) return null;
  const to=sq[sq.length-1], from=sq.length>1?sq[sq.length-2]:null;
  if(!(to.f&&to.r)||to.f!==m.to[0]||to.r!==m.to[1]) return null;
  let s=6;
  if(from){
    if(from.f&&from.r){ if(from.f!==m.from[0]||from.r!==m.from[1]) return null; s+=3; }
    else if(from.f){ if(from.f!==m.from[0]) return null; s+=1; }
    else if(from.r){ if(from.r!==m.from[1]) return null; s+=1; }
  }
  // «а восемь ферзь» — фигура после поля: превращение, а для обычного хода — «на е4 конём»
  if(!p.promo&&p.tail&&m.promotion) p={...p,promo:p.tail};
  else if(p.tail&&!p.pieces.length) p={...p,pieces:[p.tail]};
  if(p.pieces.length){ if(p.pieces[0]!==m.piece) return null; s+=2; }
  else if(!from&&m.piece!=='p') s-=1;   // «е четыре» без фигуры — скорее пешка
  if(p.cap&&!m.captured) return null;
  if(m.promotion){ if(p.promo&&p.promo!==m.promotion) return null; if(!p.promo&&m.promotion!=='q') s-=1; }
  return s;
}
// сомнение в фразе: «е4 или д4», «сыграю е4, нет, стоп» — ход не делаем
const VX_DOUBT=/(^|\s)(или|нет|не|стоп|подожди|отмена|or|no|not|wait|cancel)(\s|$)/;
/* лучшие ходы по всем вариантам распознавателя: [{m, score}] по убыванию */
function vxRank(g,alts){
  const legal=g.moves({verbose:true}); const best=new Map();
  alts.forEach((a,i)=>{
    const p=vxParse(a); if(VX_DOUBT.test(p.words)) return;
    const w=i===0?0.3:0;   // первый вариант распознавателя чуть надёжнее
    for(const m of legal){ const sc=vxScore(m,p); if(sc===null) continue; const k=m.from+m.to+(m.promotion||''); if(!best.has(k)||best.get(k).score<sc+w) best.set(k,{m,score:sc+w}); }
  });
  return [...best.values()].sort((a,b)=>b.score-a.score);
}
/* решение: один ход, выбор из нескольких, «такого хода нет» (поле услышано, а хода нет) или «не понял» */
function vxDecide(g,alts){
  const r=vxRank(g,alts);
  if(!r.length){
    const p=vxParse(alts[0]||''); const sq=vxSquares(p.seq).filter(x=>x.f&&x.r);
    if(!VX_DOUBT.test(p.words)&&(p.castle||sq.length)) return {kind:'illegal', text:(p.pieces[0]&&p.pieces[0]!=='p'?p.pieces[0].toUpperCase():'')+sq.map(x=>x.f+x.r).join('-')||(p.castle==='q'?'O-O-O':'O-O')};
    return {kind:'none'};
  }
  const close=r.filter(x=>x.score>=r[0].score-0.75).slice(0,3);
  if(close.length===1) return {kind:'one', move:r[0].m};
  return {kind:'choose', moves:close.map(x=>x.m)};
}
function vxCommand(text){ const x=vxNorm(text); const c=VX_CMD.find(([,re])=>re.test(x)); return c?c[0]:''; }

/* ---------- распознавание на самом телефоне (Chrome 139+): работает без интернета ----------
   SpeechRecognition.available() спрашиваем только по кнопке в настройках: в части сборок Chromium вызов
   роняет вкладку, поэтому при запуске страницы его не трогаем. */
const VLOCAL={state:'', checked:false};   // '' — не поддерживается; available | downloadable | downloading | unavailable
function vxSR(){ return window.SpeechRecognition||window.webkitSpeechRecognition; }
function vxLang(){ return VL==='en'?'en-US':'ru-RU'; }
function vxLocalCheck(){
  const SR=vxSR();
  if(!SR||typeof SR.available!=='function'){ VLOCAL.state=''; VLOCAL.checked=true; return Promise.resolve(''); }
  return Promise.resolve(SR.available({langs:[vxLang()],processLocally:true})).then(st=>{ VLOCAL.state=String(st||''); VLOCAL.checked=true; return VLOCAL.state; })
    .catch(()=>{ VLOCAL.state=''; VLOCAL.checked=true; return ''; });
}
function vxLocalInstall(){
  const SR=vxSR(); if(!SR||typeof SR.install!=='function') return Promise.resolve(false);
  VLOCAL.state='downloading';
  return Promise.resolve(SR.install({langs:[vxLang()],processLocally:true})).then(ok=>vxLocalCheck().then(()=>!!ok)).catch(()=>vxLocalCheck().then(()=>false));
}
// слова, которые распознавателю стоит ждать (подсказка там, где браузер это умеет)
const VX_PHRASES={ru:['конь','слон','ладья','ферзь','король','пешка','бьёт','рокировка','длинная рокировка','а','бэ','цэ','дэ','е','эф','жэ','аш','один','два','три','четыре','пять','шесть','семь','восемь','повтори','позиция','сдаюсь'],
  en:['knight','bishop','rook','queen','king','pawn','takes','castles','a','b','c','d','e','f','g','h','one','two','three','four','five','six','seven','eight','repeat','position','resign']};
/* настройка распознавателя: на телефоне без сети — локально, если язык скачан; подсказки слов */
function vxSetup(rec){
  if(VLOCAL.state==='available'&&(navigator.onLine===false||S.settings.voiceLocal)) try{ rec.processLocally=true; }catch(e){ /* старый браузер */ }
  if(rec.processLocally&&typeof window.SpeechRecognitionPhrase==='function') try{ rec.phrases=VX_PHRASES[VL==='en'?'en':'ru'].map(p=>new SpeechRecognitionPhrase(p,2)); }catch(e){ /* подсказки не поддерживаются */ }
}
