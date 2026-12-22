/* Доска анализа: ходы за любую сторону, шкала оценки, 3 лучшие линии Stockfish, расстановка позиции, загрузка PGN и FEN,
   разбор партии с отметками ошибок. Движок — свой отдельный поток (не тот, что играет), работает без сети. */
const START_FEN='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const Analyzer={ worker:null, ready:false, failed:false, asm:false, busy:false, crashes:0, dog:0, job:null, next:null, onstate:null,
  /* Contempt по умолчанию приукрашивает оценку той стороне, чей ход: оценка «качалась» и разбор ругал 1.e4 */
  init(){
    if(this.worker||this.failed) return;
    const url=(!this.asm&&wasmOk())?'/stockfish/stockfish.wasm.js':'/stockfish/stockfish.js';
    let w; const bad=()=>{ if(this.worker!==w) return; if(this.ready){ this.crash(); return; } try{ w&&w.terminate(); }catch(e){ /* уже остановлен */ } this.worker=null;
      if(!this.asm&&url.endsWith('wasm.js')){ this.asm=true; this.init(); } else { this.failed=true; this.onstate&&this.onstate(); } };
    try{ w=this.worker=new Worker(url); }catch(e){ this.worker=w=null; bad(); return; }
    w.onmessage=e=>this.line(String(e.data)); w.onerror=bad; w.postMessage('uci'); w.postMessage('setoption name Contempt value 0'); w.postMessage('setoption name Analysis Contempt value Off'); w.postMessage('isready');
    setTimeout(()=>{ if(!this.ready) bad(); },url.endsWith('wasm.js')?9000:16000);
  },
  /* движок упал или замолчал: один раз поднимаем заново с той же позицией, потом честно говорим «не работает» */
  crash(){
    clearTimeout(this.dog); const j=this.live; try{ this.worker&&this.worker.terminate(); }catch(e){ /* уже остановлен */ }
    this.worker=null; this.ready=this.busy=false; this.job=null; this.next=null;
    if(this.crashes++<1){ if(j) j.lines=[]; this.next=j; this.init(); } else { this.failed=true; this.onstate&&this.onstate(); }
  },
  line(x){
    if(x==='readyok'){ if(!this.ready){ this.ready=true; this.onstate&&this.onstate(); this.pump(); } return; }
    if(x.startsWith('bestmove')){ clearTimeout(this.dog); this.busy=false; const j=this.job; this.job=null; if(j&&j===this.live&&j.done) j.done(j.lines); this.pump(); return; }
    const j=this.job; if(!j||j!==this.live) return;
    const m=/ depth (\d+).* multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/.exec(x); if(!m||/ (lower|upper)bound /.test(x)) return;
    const sgn=j.fen.split(' ')[1]==='w'?1:-1;
    j.lines[+m[2]-1]={depth:+m[1],mate:m[3]==='mate'?sgn*m[4]:null,cp:m[3]==='cp'?sgn*m[4]:null,pv:m[5].split(' ')};
    if(j.tick&&+m[2]===1) j.tick(j.lines);
  },
  /* считать позицию; прежний расчёт прерывается. ms — сколько думать; depth — одна линия до этой глубины (ms тогда предел) */
  go(fen,ms,tick,done,depth){ this.live=this.next={fen,ms,tick,done,depth,lines:[]}; if(this.busy) this.worker.postMessage('stop'); else this.pump(); },
  pump(){ if(!this.ready||this.busy||!this.next) return; const j=this.next; this.next=null; this.job=j; this.busy=true; this.worker.postMessage('setoption name MultiPV value '+(j.depth?1:3)); this.worker.postMessage('position fen '+j.fen); this.worker.postMessage('go '+(j.depth?'depth '+j.depth+' ':'')+'movetime '+j.ms); clearTimeout(this.dog); this.dog=setTimeout(()=>this.crash(),j.ms+10000); },
  quit(){ clearTimeout(this.dog); this.crashes=0; this.live=this.next=this.job=null; this.onstate=null; if(this.worker) try{ this.worker.terminate(); }catch(e){ /* уже остановлен */ } this.worker=null; this.ready=this.busy=false; this.failed=false; }
};
/* оценка в «сантипешках» за белых для сравнения и шкалы; мат — большое число */
function anCp(l){ return l.mate!==null?(l.mate>0||Object.is(l.mate,0)?10000-Math.abs(l.mate)*10:-10000+Math.abs(l.mate)*10):l.cp; }
function anText(l){ if(l.mate!==null) return (l.mate<0?'−':'')+'М'+Math.abs(l.mate); const v=l.cp/100; return (v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1); }
function anWin(cp){ return 1/(1+Math.exp(-.00368*Math.max(-2000,Math.min(2000,cp)))); }   // доля белых на шкале, 0..1
/* отметка хода по потере шансов: ?? зевок, ? ошибка, ?! неточность */
function anMark(before,after,white){ const d=(anWin(before)-anWin(after))*(white?1:-1); return d>=.2?'??':d>=.12?'?':d>=.06?'?!':''; }
function anLineSans(fen,pv,n){ const g=new Chess(fen); const out=[]; for(const u of pv.slice(0,n)){ const no=+g.fen().split(' ')[5], w=g.turn()==='w'; const r=uciMove(g,u); if(!r) break; out.push((w?no+'. ':out.length?'':no+'… ')+nota(r.san)); } return out.join(' '); }
/* позиция годится для игры: по одному королю, соперник не под шахом, пешек нет на крайних рядах */
function anFenError(fen){
  const v=new Chess().validate_fen(fen); if(!v.valid) return t('Это не похоже на позицию FEN');
  const b=fen.split(' ')[0]; if((b.match(/K/g)||[]).length!==1||(b.match(/k/g)||[]).length!==1) return t('Нужен ровно один белый и один чёрный король');
  const rows=b.split('/'); if(/p/i.test(rows[0]+rows[7])) return t('Пешка не может стоять на первой или восьмой горизонтали');
  const p=fen.split(' '); p[1]=p[1]==='w'?'b':'w'; p[3]='-'; const g=new Chess(p.join(' ')); if(g.in_check()) return t('Король соперника уже под шахом — такого не бывает, поменяй очередь хода');
  return '';
}
function analysisScreen(o){
  o=o||{};
  let fens=[o.fen||START_FEN], moves=[], marks=[], pos=0, flip=!!o.flip, sel=null, lines=[], reviewing=false, alive=true, run=0, evals=[];
  const back=o.back||home;
  function load(fen,ucis){ const g=new Chess(fen); fens=[fen]; moves=[]; marks=[]; for(const m of ucis){ const r=typeof m==='string'&&!/^[a-h][1-8][a-h][1-8]/.test(m)?g.move(m,{sloppy:true}):uciMove(g,typeof m==='string'?m:m.from+m.to+(m.promotion||'')); if(!r) break; moves.push(r); fens.push(g.fen()); } }
  if(o.moves) load(fens[0],o.moves);
  pos=o.moves&&!o.fromStart?moves.length:0;
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><button class="btn sm" id="apgn">${t('Загрузить партию')}</button></div>
    <h2>${t('Анализ')}</h2>
    <div class="gwrap an"><div class="gleft"><div class="anboard"><div class="evalbar" id="evb" role="meter" aria-label="${t('Оценка позиции')}" aria-valuemin="-10" aria-valuemax="10"><i id="evw"></i><b id="evt">0.0</b></div><div id="abv"></div></div>
      <div class="iconbar annav"><button class="btn" id="a0" aria-label="${t('В начало')}">⏮</button><button class="btn" id="a1" aria-label="${t('Ход назад')}">←</button><button class="btn" id="a2" aria-label="${t('Ход вперёд')}">→</button><button class="btn" id="a3" aria-label="${t('В конец')}">⏭</button><button class="btn" id="aflip" aria-label="${t('Повернуть доску')}">${ico('flip')}</button><button class="btn" id="agear" aria-label="${t('Настройки доски')}">${ico('gear')}</button></div></div>
    <div class="gright"><div class="card anl"><div class="row"><b>Stockfish</b><div class="spacer"></div><span class="muted small" id="adep" aria-live="polite"></span></div><div id="alines"></div></div>
      <div class="movelist anm" id="aml"></div>
      <button class="btn primary wide" id="arev" hidden>${t('Разобрать партию')}</button>
      <div class="row" style="margin-top:8px"><button class="btn sm wide" id="aset">${t('Расставить позицию')}</button><button class="btn sm wide" id="acopy">${t('Скопировать')}</button></div>
      <p class="muted small">${t('Ходи за любую сторону — движок оценит каждый ход. Работает без сети.')}</p></div></div>`,'wide');
  const cur=()=>new Chess(fens[pos]);
  function bar(cp,txt){ const w=Math.round(anWin(cp)*100); $('#evb').style.setProperty('--w',w+'%'); $('#evb').classList.toggle('flip',flip); $('#evt').textContent=txt; $('#evb').setAttribute('aria-valuenow',(Math.max(-1000,Math.min(1000,cp))/100).toFixed(1)); }
  function drawLines(){
    const g=cur();
    if(g.game_over()){ const mate=g.in_checkmate(); bar(mate?(g.turn()==='w'?-10000:10000):0,mate?(g.turn()==='w'?'0-1':'1-0'):'½'); $('#adep').textContent=''; $('#alines').innerHTML=`<p>${mate?t('Мат'):t('Ничья')}</p>`; return; }
    if(Analyzer.failed){ $('#adep').textContent=''; $('#alines').innerHTML=`<p class="muted">${t('Движок не запустился в этом браузере. Ходить и смотреть партии можно без него.')}</p>`; return; }
    if(!lines[0]){ $('#adep').textContent=Analyzer.ready?t('думает…'):t('загружается…'); $('#alines').innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; return; }
    $('#adep').textContent=t('глубина {n}',{n:lines[0].depth}); bar(anCp(lines[0]),anText(lines[0]));
    // кнопки линий не пересоздаём, пока движок думает, — иначе касание терялось бы; ход берём тот, что был виден при нажатии
    const ls=lines.filter(Boolean); let bs=$$('.aline');
    if(bs.length!==ls.length){ $('#alines').innerHTML=ls.map(()=>'<button class="aline"><b></b><span></span></button>').join(''); bs=$$('.aline');
      bs.forEach(b=>{ b.onpointerdown=()=>{ b.dataset.p=b.dataset.m; }; b.onclick=()=>{ const u=b.dataset.p||b.dataset.m; delete b.dataset.p; play(u); }; }); }
    ls.forEach((l,i)=>{ const b=bs[i]; b.dataset.m=l.pv[0]; b.firstChild.className=anCp(l)<0?'neg':''; b.firstChild.textContent=anText(l); b.lastChild.textContent=anLineSans(fens[pos],l.pv,8); });
  }
  function think(){
    lines=[]; drawLines(); if(cur().game_over()||Analyzer.failed) return; const at=fens[pos];
    const upd=ls=>{ if(!alive||fens[pos]!==at||reviewing) return; lines=ls.slice(); drawLines(); drawArrow(); };
    Analyzer.go(at,6000,upd,upd);
  }
  /* движок обновляет только стрелку: перерисовка всей доски посреди касания теряла бы ход */
  function drawArrow(){ const b=lines[0]&&lines[0].pv[0], ab=$('#ab'); if(!ab) return; const old=ab.querySelector('.arrows'); if(old) old.remove(); if(b&&!sel) ab.insertAdjacentHTML('beforeend',arrowsSVG([[b.slice(0,2),b.slice(2,4)]],flip)); }
  function drawBoard(){
    const g=cur(), last=moves[pos-1], hl={}; if(last){ hl[last.from]='last'; hl[last.to]='last'; }
    if(sel){ hl[sel]='hl'; g.moves({square:sel,verbose:true}).forEach(m=>{ hl[m.to]=(hl[m.to]?hl[m.to]+' ':'')+'dot'; }); }
    $('#abv').innerHTML=boardHTML({get:getterFromGame(g),flip,hl,click:true,id:'ab'}); drawArrow();
    $$('#ab .sq').forEach(el=>{ el.onclick=()=>tap(el.dataset.sq); });
  }
  function drawMoves(){
    const first=fens[0].split(' '), off=first[1]==='b'?1:0, n0=+first[5]||1;
    $('#aml').innerHTML=moves.length?moves.map((m,k)=>{ const i=k+off; return `${i%2===0?`<span class="n">${n0+i/2}.</span>`:k===0?`<span class="n">${n0}…</span>`:''}<button class="m${k+1===pos?' on':''}${marks[k]?' mk'+marks[k].length+(marks[k]==='?!'?'i':''):''}" data-p="${k+1}">${nota(m.san)}${marks[k]||''}</button>`; }).join(' '):`<span class="muted">${t('Ходов пока нет')}</span>`;
    $$('#aml .m').forEach(b=>{ b.onclick=()=>goTo(+b.dataset.p); }); const on_=$('#aml .on'), ml=$('#aml'); if(on_) ml.scrollTop=on_.offsetTop-ml.offsetTop-40;
    $('#a0').disabled=$('#a1').disabled=pos===0; $('#a2').disabled=$('#a3').disabled=pos===moves.length; $('#arev').hidden=moves.length<6||reviewing||Analyzer.failed;
  }
  function all(){ sel=null; drawMoves(); think(); drawBoard(); }
  function goTo(p){ if(reviewing) return; p=Math.max(0,Math.min(moves.length,p)); if(p===pos) return; const fwd=p===pos+1; pos=p; if(fwd) Sound.move(moves[p-1]); else Sound.play('tap'); all(); }
  function play(u){
    if(reviewing) return; const nx=moves[pos]; if(nx&&nx.from+nx.to+(nx.promotion||'')===u){ goTo(pos+1); return; }
    const g=cur(), r=uciMove(g,u); if(!r) return; moves=moves.slice(0,pos); marks=marks.slice(0,pos); fens=fens.slice(0,pos+1); moves.push(r); fens.push(g.fen()); pos++; Sound.move(r); all();
  }
  function tap(s){
    if(reviewing) return; const g=cur(), p=g.get(s);
    if(sel&&sel!==s){ const c=g.moves({verbose:true}).filter(m=>m.from===sel&&m.to===s);
      if(c.length>1){ const from=sel; const ov=overlay(`<div class="card dlg"><p class="dlgt">${t('Во что превратить пешку?')}</p><div class="row">${['q','r','b','n'].map(x=>`<button class="btn wide" data-pr="${x}">${pieceSpan({color:g.turn(),type:x})}</button>`).join('')}</div></div>`); ov.querySelectorAll('[data-pr]').forEach(b=>{ b.onclick=()=>{ ov.remove(); play(from+s+b.dataset.pr); }; }); return; }
      if(c.length){ play(sel+s); return; } }
    sel=p&&p.color===g.turn()&&sel!==s?s:null; drawBoard();
  }
  /* разбор партии: короткий расчёт каждой позиции, потом отметки ошибок */
  function review(){
    reviewing=true; const ev=evals=[], my=++run; drawMoves(); const btn=$('#arev'); btn.hidden=false; btn.disabled=true;
    const step=i=>{ if(!alive||my!==run) return; if(i>=fens.length){ finish(); return; }
      btn.textContent=t('Разбираю: {a} из {n}',{a:i,n:moves.length}); const g=new Chess(fens[i]);
      if(g.game_over()){ ev[i]=g.in_checkmate()?(g.turn()==='w'?-10000:10000):0; step(i+1); return; }
      // до одной глубины на любом телефоне: по времени под нагрузкой отметки «скакали» и ругали хорошие ходы
      Analyzer.go(fens[i],5000,null,ls=>{ ev[i]=ls[0]?anCp(ls[0]):(ev[i-1]||0); step(i+1); },14); };
    const finish=()=>{ reviewing=false; btn.disabled=false; btn.textContent=t('Разобрать партию'); marks=moves.map((m,k)=>anMark(ev[k],ev[k+1],m.color==='w'));
      const n=x=>marks.filter(y=>y===x).length; toast(t('Зевков {a}, ошибок {b}, неточностей {c}',{a:n('??'),b:n('?'),c:n('?!')})); const f=marks.findIndex(x=>x==='??'||x==='?'); if(f>=0) pos=f+1; all(); };
    step(0);
  }
  function stopReview(){ if(!reviewing) return; run++; reviewing=false; const b=$('#arev'); if(b){ b.disabled=false; b.textContent=t('Разобрать партию'); } }
  function loadDialog(){
    const ov=overlay(`<div class="card dlg wide"><h3>${t('Загрузить партию')}</h3><p class="muted small">${t('Вставь запись партии (PGN) с chess.com или lichess.org или позицию (FEN).')}</p><textarea class="pgn" id="apt" aria-label="PGN / FEN"></textarea><input type="file" id="apf" accept=".pgn,.txt,text/plain" hidden><div class="row"><button class="btn sm wide" data-f>${t('Выбрать файл')}</button></div><p class="small bad" id="ape"></p><div class="row"><button class="btn primary wide" data-y>${t('Открыть')}</button><button class="btn wide" data-n>${t('Отмена')}</button></div></div>`);
    const q=s=>ov.querySelector(s); q('[data-n]').onclick=()=>ov.remove(); q('[data-f]').onclick=()=>q('#apf').click();
    q('#apf').onchange=e=>{ const f=e.target.files[0]; if(!f) return; if(f.size>1e6){ q('#ape').textContent=t('Файл слишком большой'); return; } const rd=new FileReader(); rd.onload=()=>{ q('#apt').value=String(rd.result); }; rd.readAsText(f); };
    q('[data-y]').onclick=()=>{ const x=q('#apt').value.trim(); if(!x) return;
      if(/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}/.test(x)){ const p=x.split(/\s+/); const fen=[p[0],p[1]||'w',p[2]||'-',p[3]||'-',p[4]||'0',p[5]||'1'].join(' '); const er=anFenError(fen); if(er){ q('#ape').textContent=er; return; } ov.remove(); stopReview(); load(fen,[]); pos=0; all(); return; }
      const one=x.split(/\n\s*\n(?=\[Event )/)[0], g=new Chess();   // в файле несколько партий — берём первую
      if(!g.load_pgn(one.replace(/\r/g,''),{sloppy:true})||!g.history().length){ q('#ape').textContent=t('Не получилось прочитать партию. Проверь запись.'); return; }
      const h=g.header(); ov.remove(); stopReview(); load(h.SetUp==='1'&&h.FEN?h.FEN:START_FEN,g.history()); pos=0; all(); };
  }
  on('back','click',back); on('a0','click',()=>goTo(0)); on('a1','click',()=>goTo(pos-1)); on('a2','click',()=>goTo(pos+1)); on('a3','click',()=>goTo(moves.length));
  on('aflip','click',()=>{ flip=!flip; drawBoard(); $('#evb').classList.toggle('flip',flip); }); on('agear','click',e=>boardMenu(e.currentTarget,drawBoard));
  on('apgn','click',loadDialog); on('arev','click',review); on('aset','click',()=>{ if(!reviewing) setupScreen(fens[pos],{flip,back:()=>analysisScreen({fen:fens[0],moves:moves.slice(),flip,back}),done:fen=>analysisScreen({fen,flip,back})}); });
  on('acopy','click',async()=>{ const g=new Chess(fens[0]); moves.forEach(m=>g.move(m)); const x=moves.length?g.pgn():fens[pos]; try{ await navigator.clipboard.writeText(x); toast(moves.length?t('PGN скопирован'):t('Позиция скопирована')); }catch(e){ toast(t('Браузер не дал скопировать')); } });
  const key=e=>{ if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||$('.overlay')) return; const k={ArrowLeft:()=>goTo(pos-1),ArrowRight:()=>goTo(pos+1),Home:()=>goTo(0),End:()=>goTo(moves.length)}[e.key]; if(k){ e.preventDefault(); k(); } };
  document.addEventListener('keydown',key); cleanups.push(()=>{ alive=false; document.removeEventListener('keydown',key); Analyzer.quit(); });
  Analyzer.onstate=()=>{ if(!alive) return; if(Analyzer.failed&&reviewing){ stopReview(); drawMoves(); } drawLines(); }; Analyzer.init(); bar(0,'0.0'); all();
  window.__vs.an={fens:()=>fens,pos:()=>pos,marks:()=>marks,lines:()=>lines,reviewing:()=>reviewing,evals:()=>evals};
}
/* расстановка позиции */
function setupScreen(fen,o){
  const g=new Chess(fen); let turn=fen.split(' ')[1], brush='wp', flip=o.flip; const cells=Object.create(null); ALL_SQ.forEach(s=>{ const p=g.get(s); if(p) cells[s]=p; });
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button></div><h2>${t('Расставить позицию')}</h2><div class="gwrap"><div class="gleft"><div id="sbv"></div></div><div class="gright">
    <p class="muted small">${t('Выбери фигуру и касайся полей. Ещё раз — убрать.')}</p>
    <div class="palette">${['w','b'].map(c=>['k','q','r','b','n','p'].map(p=>`<button class="btn pb" data-b="${c+p}" aria-label="${pname(p)}">${pieceSpan({color:c,type:p})}</button>`).join('')).join('')}</div><button class="btn sm wide pb" data-b="x">${t('Ластик')}</button>
    <div class="seg" id="sturn" style="margin-top:10px"><button data-v="w">${t('Ход белых')}</button><button data-v="b">${t('Ход чёрных')}</button></div>
    <div class="row" style="margin-top:8px"><button class="btn sm wide" id="sclr">${t('Очистить')}</button><button class="btn sm wide" id="sst">${t('Начальная')}</button><button class="btn sm" id="sflip" aria-label="${t('Повернуть доску')}">${ico('flip')}</button></div>
    <p class="small bad" id="serr" aria-live="polite"></p><button class="btn primary wide" id="sok">${t('Анализировать')}</button></div></div>`,'wide');
  function toFen(){ const rows=[]; for(let r=8;r>=1;r--){ let x='',e=0; for(const f of FILES){ const p=cells[f+r]; if(!p){ e++; continue; } if(e){ x+=e; e=0; } x+=p.color==='w'?p.type.toUpperCase():p.type; } rows.push(x+(e||'')); }
    const is=(s,c,y)=>cells[s]&&cells[s].color===c&&cells[s].type===y; let ca=''; if(is('e1','w','k')){ if(is('h1','w','r')) ca+='K'; if(is('a1','w','r')) ca+='Q'; } if(is('e8','b','k')){ if(is('h8','b','r')) ca+='k'; if(is('a8','b','r')) ca+='q'; }
    return `${rows.join('/')} ${turn} ${ca||'-'} - 0 1`; }
  function draw(){ $('#sbv').innerHTML=boardHTML({get:s=>cells[s]||null,flip,click:true}); $$('#sbv .sq').forEach(el=>{ el.onclick=()=>{ const s=el.dataset.sq, c=cells[s]; if(brush==='x'||(c&&c.color+c.type===brush)) delete cells[s]; else cells[s]={color:brush[0],type:brush[1]}; Sound.play('tap'); draw(); }; });
    $$('.pb').forEach(b=>b.classList.toggle('on',b.dataset.b===brush)); $$('#sturn button').forEach(b=>b.classList.toggle('on',b.dataset.v===turn)); }
  bindBack(o.back); $$('.pb').forEach(b=>{ b.onclick=()=>{ brush=b.dataset.b; draw(); }; }); $$('#sturn button').forEach(b=>{ b.onclick=()=>{ turn=b.dataset.v; draw(); }; });
  on('sclr','click',()=>{ ALL_SQ.forEach(s=>{ delete cells[s]; }); draw(); }); on('sst','click',()=>{ const n=new Chess(); ALL_SQ.forEach(s=>{ const p=n.get(s); if(p) cells[s]=p; else delete cells[s]; }); turn='w'; draw(); }); on('sflip','click',()=>{ flip=!flip; draw(); });
  on('sok','click',()=>{ const f=toFen(), er=anFenError(f); if(er){ $('#serr').textContent=er; return; } o.done(f); }); draw();
}
