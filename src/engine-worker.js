/* Встроенный движок в отдельном потоке (Web Worker): перебор на глубину 2–3 на телефоне занимает секунды,
   в главном потоке он замораживал экран. Сборка (build.py) кладёт сюда chess.js и пишет public/builtin.js. */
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
function shuffleArr(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function builtinMove(fen,depth,noise){
  const g=new Chess(fen); const ms=shuffleArr(g.moves({verbose:true}));
  let best=null,bv=-Infinity;
  for(const m of ms){ g.move(m); const v=-negamax(g,depth-1,-Infinity,Infinity,1)+(Math.random()*2-1)*noise; g.undo(); if(v>bv){bv=v;best=m;} }
  return best;
}
if(typeof self!=='undefined'&&typeof window==='undefined'){
  self.onmessage=e=>{
    const d=e.data||{};
    let m=null; try{ m=builtinMove(String(d.fen),Math.max(1,Math.min(4,d.depth|0)),+d.noise||0); }catch(err){ m=null; }
    self.postMessage({id:d.id, move:m&&{from:m.from,to:m.to,promotion:m.promotion||''}});
  };
}
