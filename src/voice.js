/* Голосовой ход. Распознаватель часто слышит не то («конь эх три», «NF3», «лодья f1»), поэтому сверяем все его варианты
   с возможными ходами. Правило: ход делается сам только по полностью распознанному ходу; всё неточное — кнопки на выбор.
   Чётко названный невозможный ход невозможным и остаётся: подменять его похожим нельзя, это ошибка ученика. */
const VOICE_PIECE=[['Q',/^(ферз|ферс|королев|queen|квин)/],['K',/^(корол|кароль|kings?$)/],['R',/^(ладь|ладе|лодь|тура$|rook|рук$)/],['B',/^(слон|офицер|bishop|бишоп)/],['N',/^(кон(ь|я|е|ю|и|ем|ём)?$|лошад|knight|night$|найт)/],['P',/^(пешк|пешек|pawn)/]];
const VOICE_TAKE=/^(бь[её]т|бер[её]т|взял|взять|руби|съел|ест$|takes?$|taking$|captures?$|x$)/;
const voiceWords = text => String(text).toLowerCase().replace(/ё/g,'е').split(/[\s,.;:!?\-–—+#=]+/).filter(Boolean);
const wordPiece = w => { const p=VOICE_PIECE.find(([,re])=>re.test(w)); return p?p[0]:''; };
/* ходящая фигура — первая названная до слова «бьёт»: в «конь бьёт ферзя» ходит конь */
function spokenPiece(words){
  const k=words.findIndex(w=>VOICE_TAKE.test(w));
  for(const w of (k<0?words:words.slice(0,k))){ const p=wordPiece(w); if(p) return p; }
  return '';
}
/* 'O-O' | 'O-O-O' | 'any' | '' — рокировка: слово «рокировка»/castle без поля или вся фраза «короткая», «ноль ноль» */
function spokenCastle(text){
  const x=voiceWords(text).join(' ');
  if(/^(0|o|о|ноль|нуль)( (0|o|о|ноль|нуль)){2}$|^000$/.test(x)) return 'O-O-O';
  if(/^(0|o|о|ноль|нуль) (0|o|о|ноль|нуль)$|^00$/.test(x)) return 'O-O';
  if(/^(в )?длинн\S*$/.test(x)) return 'O-O-O';
  if(/^(в )?коротк\S*$/.test(x)) return 'O-O';
  if(!/рокир|castl/.test(x)||/[1-8]/.test(x)) return '';
  return /длин|больш|long|queen|ферзев/.test(x)?'O-O-O':/коротк|мал|short|king|королев/.test(x)?'O-O':'any';
}
function voiceTokens(text){
  const words=voiceWords(text), files=[], ranks=[], seq=[];
  for(const tok of words.flatMap(w=>/\d/.test(w)?(w.match(/[a-zа-я]+|\d/g)||[]):[w])){
    if(SP_NUM[tok]){ ranks.push(SP_NUM[tok]); seq.push(SP_NUM[tok]); }
    else if(SP_FILE[tok]){ files.push(SP_FILE[tok]); seq.push(SP_FILE[tok]); }
    else seq.push(' ');
  }
  return {piece:spokenPiece(words).toLowerCase(),squares:seq.join('').match(/[a-h][1-8]/g)||[],files,ranks,take:words.some(w=>VOICE_TAKE.test(w))};
}
function voiceScore(m,h){
  let s=0;
  if(h.squares.includes(m.to)) s+=6; else { if(h.files.includes(m.to[0])) s+=1.5; if(h.ranks.includes(m.to[1])) s+=1.5; }
  if(h.piece) s+= h.piece===m.piece?3:-3;
  if(h.take) s+= m.captured?1.5:-1.5;
  return s;
}
/* один вариант распознавателя → {ms: подходящие ходы, said: запись хода} или null, если это не полный ход */
function voiceExact(g,a){
  const c=spokenCastle(a);
  if(c) return {ms:g.moves({verbose:true}).filter(m=>c==='any'?/[kq]/.test(m.flags):m.flags.includes(c==='O-O'?'k':'q')),said:c==='any'?'O-O':c};
  const p=parseSpoken(a); if(p) return {ms:matchMove(g,p),said:p};
  const raw=String(a).trim(), pieceFirst=/^[KQRBN][a-hA-H]?[xX]?[a-hA-H][1-8]/.test(raw);
  for(const v of [raw,raw.charAt(0)+raw.slice(1).toLowerCase()].concat(pieceFirst?[]:[raw.toLowerCase()])){
    const n=normalizeTyped(v); if(/^([KQRBN]?[a-h]?[1-8]?[a-h][1-8](=[QRBN])?|[a-h][1-8][a-h][1-8][qrbnQRBN]?)$/.test(n)) return {ms:matchMove(g,n),said:n};
  }
  return null;
}
/* alts — варианты распознавателя, первый самый вероятный. Ответ: {move} | {choices} | {none:true, said?} */
function voicePick(g,alts){
  alts=alts.filter(a=>String(a).trim()); if(!alts.length) return {none:true};
  const first=voiceExact(g,alts[0]);
  if(first&&first.ms.length) return first.ms.length===1?{move:first.ms[0]}:{choices:first.ms.slice(0,4)};
  for(const a of alts.slice(1)){
    const r=voiceExact(g,a); if(!r||!r.ms.length) continue;
    // первый вариант — чёткий, но невозможный ход: созвучный второй сами не играем, спрашиваем
    return !first&&r.ms.length===1?{move:r.ms[0]}:{choices:r.ms.slice(0,4)};
  }
  if(first) return {none:true,said:first.said};
  const ranked=g.moves({verbose:true}).filter(m=>!m.promotion||m.promotion==='q')
    .map(m=>({m,s:Math.max(...alts.map((a,i)=>voiceScore(m,voiceTokens(a))*(i?0.7:1)))})).sort((a,b)=>b.s-a.s);
  if(!ranked.length||ranked[0].s<3) return {none:true};
  return {choices:ranked.filter(r=>r.s>=Math.max(3,ranked[0].s-1.5)).slice(0,4).map(r=>r.m)};
}
