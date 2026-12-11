/* Перебор для задач «мат в 2» (общий для страницы и tools/gen_mate2.cjs). g — объект chess.js. */
function mateIn1(g){ const out=[]; for(const m of g.moves({verbose:true})){ g.move(m); if(g.in_checkmate()) out.push(m); g.undo(); } return out; }
/* После хода белых (ходят чёрные): на любой ответ есть мат в 1? Пустой список ответов (пат/мат) — не решение. */
function forcedMateAfter(g){
  if(g.in_checkmate()) return true;
  const replies=g.moves({verbose:true}); if(!replies.length) return false;
  for(const r of replies){ g.move(r); const ok=mateIn1(g).length>0; g.undo(); if(!ok) return false; }
  return true;
}
/* Ключевые ходы мата в 2 (SAN) или null, если в позиции есть мат в 1 */
function mate2Keys(ChessCls,fen){
  const g=new ChessCls(fen); if(mateIn1(g).length) return null;
  const keys=[];
  for(const m of g.moves({verbose:true})){ g.move(m); if(forcedMateAfter(g)) keys.push(m.san); g.undo(); }
  return keys;
}
/* Самая упорная защита: ответ, после которого у белых меньше всего матующих ходов */
function toughestReply(g,rand){
  let best=[], bestN=1e9;
  for(const r of g.moves({verbose:true})){ g.move(r); const n=mateIn1(g).length; g.undo(); if(n<bestN){ best=[r]; bestN=n; } else if(n===bestN) best.push(r); }
  return best.length?best[Math.floor((rand||Math.random)()*best.length)]:null;
}
if(typeof module!=='undefined') module.exports={mateIn1,forcedMateAfter,mate2Keys,toughestReply};
