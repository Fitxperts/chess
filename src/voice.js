/* Голосовой ход: распознаватель часто слышит не то («конь эх три», «f 3», «слон на це четыре», «NF3»).
   Поэтому сверяем ВСЕ варианты распознавателя со списком ходов, которые сейчас можно сделать:
   точное совпадение — ход делается сразу; иначе считаем, насколько каждый возможный ход похож на услышанное,
   и либо делаем единственный подходящий, либо показываем 2–4 кнопки на выбор. */
const VOICE_PIECE=[['k',/корол|кароль|king/],['q',/ферз|ферс|королев|queen|квин/],['r',/лад[ьеи]|лодь|тура|rook|рук\b/],['b',/слон|офицер|bishop|бишоп/],['n',/кон[ьяеёю]|конем|кони\b|кон\b|лошад|knight|night|найт/],['p',/пешк|пешек|pawn/]];
const VOICE_TAKE=/бь[её]т|бер[её]т|взял|взять|рубит|съел|ест\b|takes|take|captures|\bx\b|на проходе/;
function voiceTokens(text){
  const x=String(text).toLowerCase().replace(/ё/g,'е');
  const raw=x.split(/[\s,.;:!?\-–—]+/).filter(Boolean).flatMap(tok=>tok.match(/[a-zа-я]+|\d/g)||[]);
  const files=[], ranks=[], seq=[];
  for(const tok of raw){
    if(SP_NUM[tok]){ ranks.push(SP_NUM[tok]); seq.push(SP_NUM[tok]); }
    else if(SP_FILE[tok]){ files.push(SP_FILE[tok]); seq.push(SP_FILE[tok]); }
    else if(/^[a-h]{2}$/.test(tok)){ files.push(tok[0],tok[1]); seq.push(tok[0],tok[1]); }   // «bc» в «bc4»
    else seq.push(' ');
  }
  const squares=(seq.join('').match(/[a-h][1-8]/g))||[];
  let piece=''; for(const [p,re] of VOICE_PIECE){ if(re.test(x)){ piece=p; break; } }
  return {x,piece,squares,files,ranks,take:VOICE_TAKE.test(x)};
}
function voiceScore(m,h){
  let s=0;
  const iTo=h.squares.lastIndexOf(m.to);
  if(iTo>=0) s+=6; else { if(h.files.includes(m.to[0])) s+=1.5; if(h.ranks.includes(m.to[1])) s+=1.5; }
  if(h.squares.includes(m.from)&&m.from!==m.to&&h.squares.indexOf(m.from)!==iTo) s+=4;
  else if(h.squares.length<2&&h.files.includes(m.from[0])&&m.from[0]!==m.to[0]) s+=1;
  if(h.piece){ s+= h.piece===m.piece?3:-3; } else if(m.piece==='p'&&h.squares.length===1) s+=1;
  if(h.take) s+= m.captured?1.5:-1.5;
  return s;
}
/* alts — варианты распознавателя (первый — самый вероятный). Ответ: {move} | {choices:[ходы]} | {none:true} */
function voicePick(g,alts){
  const legal=g.moves({verbose:true});
  if(!legal.length) return {none:true};
  for(const a of alts){
    if(/рокир|castl|коротк|длинн|ноль|нуль/.test(String(a).toLowerCase())){
      const long=/длин|больш|long|queen|ферзев|(ноль|нуль)\D*(ноль|нуль)\D*(ноль|нуль)/.test(String(a).toLowerCase());
      const c=legal.filter(m=>m.flags.includes(long?'q':'k')); if(c.length===1) return {move:c[0]};
    }
    const p=parseSpoken(a); if(p){ const ms=matchMove(g,p); if(ms.length===1) return {move:ms[0]}; }
    const raw=String(a).trim();
    for(const v of [raw, raw.charAt(0)+raw.slice(1).toLowerCase(), raw.toLowerCase()]){
      const typed=normalizeTyped(v); if(!typed||typed.length>7) continue;
      const ms=matchMove(g,typed); if(ms.length===1) return {move:ms[0]};
    }
  }
  const total=new Map();
  alts.forEach((a,i)=>{ const h=voiceTokens(a); const w=i===0?1:0.7;
    for(const m of legal){ if(m.promotion&&m.promotion!=='q') continue; const k=m.from+m.to; total.set(k,Math.max(total.get(k)||-99,voiceScore(m,h)*w)); } });
  const ranked=legal.filter(m=>!m.promotion||m.promotion==='q').map(m=>({m,s:total.get(m.from+m.to)})).sort((a,b)=>b.s-a.s);
  if(!ranked.length||ranked[0].s<3) return {none:true};
  const top=ranked[0].s;
  if(top>=6&&(ranked.length===1||top-ranked[1].s>=2)) return {move:ranked[0].m};
  return {choices:ranked.filter(r=>r.s>=Math.max(3,top-3)).slice(0,4).map(r=>r.m)};
}
