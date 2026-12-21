/* ============================== доска анализа ==============================
   Как «Анализ» на сайтах задач: своя позиция (FEN или из задачи/партии), ходы касанием или словами,
   назад/вперёд по ходам, поворот доски, оценка Stockfish с лучшим продолжением — и сверх того:
   «Реши эту позицию вслепую» — доска прячется, позиция звучит голосом. Работает без сети. */

const Analyse={ token:0 };
/* оценка позиции: {cp|mate, pv:[uci…]} за ms миллисекунд; null — движок недоступен */
function sfAnalyse(fen,ms){
  return new Promise(res=>{
    Engine.init();
    const my=++Analyse.token;
    const wait=async()=>{ for(let i=0;i<40&&!Engine.ready&&!Engine.failed;i++) await new Promise(r=>setTimeout(r,150)); };
    wait().then(()=>{
      if(my!==Analyse.token) return res(null);
      if(!Engine.ready||Engine.failed||!Engine.worker) return res(null);
      let last=null;
      const prev=Engine.worker.onmessage;
      const job=Engine.queue.then(()=>new Promise(done=>{
        const w=Engine.worker; if(!w||my!==Analyse.token){ done(); return; }   // позицию уже сменили — не считаем зря
        const to=setTimeout(()=>{ w.onmessage=prev; done(); },ms+4000);
        w.onmessage=e=>{ const line=String(e.data);
          if(line.startsWith('info')&&/ pv /.test(line)){ const sc=/score (cp|mate) (-?\d+)/.exec(line); const pv=/ pv (.+)$/.exec(line); if(sc&&pv) last={[sc[1]]:+sc[2], pv:pv[1].trim().split(' ')}; }
          if(line.startsWith('bestmove')){ clearTimeout(to); w.onmessage=prev; done(); } };
        w.postMessage('setoption name Skill Level value 20');
        w.postMessage('position fen '+fen);
        w.postMessage('go movetime '+ms);
      }));
      Engine.queue=job.catch(()=>null);
      job.then(()=>res(my===Analyse.token?last:null));
    });
  });
}
function evalText(ev,turn){
  if(!ev) return t('Оценка недоступна');
  const sign=turn==='w'?1:-1;   // оценка Stockfish — с точки зрения того, кто ходит; показываем за белых
  if(ev.mate!==undefined){ const m=ev.mate*sign; return m>0?t('Белые ставят мат в {n}',{n:Math.abs(m)}):t('Чёрные ставят мат в {n}',{n:Math.abs(m)}); }
  const cp=ev.cp*sign/100; return (cp>0?'+':'')+cp.toFixed(1);
}
function pvSan(fen,pv,n){ const g=new Chess(fen); const out=[]; for(const u of pv.slice(0,n)){ const m=g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined}); if(!m) break; out.push(nota(m.san)); } return out.join(' '); }

function analysisScreen(startFen,sans){
  let base=startFen&&validFen(startFen)?startFen:new Chess().fen();
  const line=[]; if(sans){ const g0=new Chess(base); for(const s of sans){ const m=g0.move(s); if(!m) break; line.push(m.san); } }
  let pos=line.length, flip=false, sel=null, blind=false, evOn=true;
  const gAt=()=>{ const g=new Chess(base); for(let i=0;i<pos;i++) g.move(line[i]); return g; };
  screen(`<div class="top"><button class="back" id="back">← ${t('Назад')}</button><div class="spacer"></div><span class="pill" id="aeval">…</span></div>
    <div class="gwrap"><div class="gleft"><div id="av"></div>
      <div class="row pznav"><button class="btn sm" id="a0" aria-label="${t('В начало')}">⏮</button><button class="btn sm" id="ap" aria-label="${t('Ход назад')}">←</button><button class="btn sm" id="an" aria-label="${t('Ход вперёд')}">→</button><button class="btn sm" id="ae" aria-label="${t('В конец')}">⏭</button><div class="spacer"></div><button class="btn sm" id="af" title="${t('Повернуть доску')}" aria-label="${t('Повернуть доску')}">${ico('flip')}</button></div></div>
    <div class="gright">
      <div class="card coach"><div class="muted small">${t('Лучшее продолжение')}</div><div id="apv">…</div></div>
      <div class="movelist" id="aml"></div>
      <div class="status" id="status" aria-live="polite"></div>
      <div id="mi">${moveInputHTML()}</div>
      <div class="tools"><button class="btn sm" id="ablind">🙈 ${t('Решить вслепую')}</button><button class="btn sm" id="aread">${ico('ear')} ${t('Прочитать позицию')}</button><button class="btn sm" id="aev">${t('Оценка: вкл')}</button><button class="btn sm" id="anew">${t('Начальная позиция')}</button></div>
      <div class="inputrow" style="margin-top:8px"><input id="afen" placeholder="${t('Вставь FEN позиции')}" aria-label="FEN" autocomplete="off" spellcheck="false"><button class="btn" id="aload">${t('Открыть')}</button></div>
      <div class="row" style="margin-top:8px"><button class="btn sm wide" id="acp">${t('Скопировать FEN')}</button></div>
    </div></div>`,'wide');
  on('back','click',()=>home());
  const setStatus=x=>{ $('#status').textContent=x; };
  async function evalNow(){
    const g=gAt(); const fen=g.fen();
    if(!evOn){ $('#aeval').textContent='—'; $('#apv').textContent=t('Оценка выключена'); return; }
    if(g.game_over()){ $('#aeval').textContent=g.in_checkmate()?t('Мат'):t('Ничья'); $('#apv').textContent='—'; return; }
    $('#aeval').textContent='…'; $('#apv').textContent=t('Движок думает…');
    const ev=await sfAnalyse(fen,700);
    if(!document.getElementById('aeval')||gAt().fen()!==fen) return;
    $('#aeval').textContent=evalText(ev,g.turn());
    $('#apv').textContent=ev&&ev.pv?pvSan(fen,ev.pv,6):t('Оценка недоступна');
  }
  function render(){
    const g=gAt(); const h=g.history({verbose:true}); const last=h[h.length-1];
    const hl={}; if(last){ hl[last.from]='last'; hl[last.to]='last'; }
    if(sel){ hl[sel]='hl'; g.moves({square:sel,verbose:true}).forEach(m=>{ hl[m.to]=(hl[m.to]?hl[m.to]+' ':'')+'dot'; }); }
    $('#av').innerHTML=blind?`<div class="hidden-board">${t('Доска спрятана. Найди лучший ход в уме — скажи или напиши его.')}<br><button class="btn sm" id="ashow" style="margin-top:10px">👁 ${t('Показать доску')}</button></div>`
      :boardHTML({get:getterFromGame(g),flip,hl,click:true,id:'ab'});
    const b=$('#ab'); if(b) b.querySelectorAll('.sq').forEach(el=>{ el.onclick=()=>tap(el.dataset.sq); });
    on('ashow','click',()=>{ blind=false; render(); });
    const startNo=+base.split(' ')[5]||1, w0=base.split(' ')[1]==='w';
    $('#aml').innerHTML=line.length?line.map((s,i)=>{ const ply=i+(w0?0:1); const no=startNo+Math.floor(ply/2);
      return (ply%2===0||i===0?`<span class="n">${no}.${ply%2?'..':''}</span>`:'')+`<button class="mvb${i===pos-1?' on':''}" data-p="${i+1}">${nota(s)}</button>`; }).join(' '):`<span class="muted">${t('Ходов пока нет')}</span>`;
    $$('#aml .mvb').forEach(x=>{ x.onclick=()=>{ pos=+x.dataset.p; sel=null; render(); }; });
    $('#afen').value='';
    evalNow();
  }
  function play(m){ const g=gAt(); const r=g.move(m); if(!r) return false; line.length=pos; line.push(r.san); pos++; sel=null; render(); speak(sanSpeech(r.san)); return true; }
  function tap(s){
    const g=gAt(); const p=g.get(s);
    if(sel&&sel!==s){ const c=g.moves({verbose:true}).filter(m=>m.from===sel&&m.to===s); if(c.length){ play({from:sel,to:s,promotion:'q'}); return; } }
    sel=p&&p.color===g.turn()?(sel===s?null:s):null; render();
  }
  bindMoveInput({ g:()=>gAt(), canMove:()=>true, setStatus, onError:x=>setStatus(t('Хода «{m}» в этой позиции нет. Проверь, где стоят фигуры.',{m:x})), onMove:mv=>play({from:mv.from,to:mv.to,promotion:mv.promotion||'q'}) });
  on('a0','click',()=>{ pos=0; sel=null; render(); }); on('ae','click',()=>{ pos=line.length; sel=null; render(); });
  on('ap','click',()=>{ if(pos>0){ pos--; sel=null; render(); } }); on('an','click',()=>{ if(pos<line.length){ pos++; sel=null; render(); } });
  on('af','click',()=>{ flip=!flip; render(); });
  on('ablind','click',()=>{ blind=true; render(); const g=gAt(); speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+(g.turn()==='w'?tv('Ход белых.'):tv('Ход чёрных.')),true); });
  on('aread','click',()=>{ const g=gAt(); speak(tv('Белые: ')+pieceListSpeech(g,'w')+'. '+tv('Чёрные: ')+pieceListSpeech(g,'b')+'. '+(g.turn()==='w'?tv('Ход белых.'):tv('Ход чёрных.')),true); });
  on('aev','click',()=>{ evOn=!evOn; $('#aev').textContent=evOn?t('Оценка: вкл'):t('Оценка: выкл'); evalNow(); });
  on('anew','click',()=>{ base=new Chess().fen(); line.length=0; pos=0; sel=null; render(); });
  const load=()=>{ const f=$('#afen').value.trim(); if(!validFen(f)){ setStatus(t('Это не FEN. Пример: rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')); return; } base=new Chess(f).fen(); line.length=0; pos=0; sel=null; setStatus(''); render(); };
  on('aload','click',load); $('#afen').addEventListener('keydown',e=>{ if(e.key==='Enter') load(); });
  on('acp','click',async()=>{ const f=gAt().fen(); try{ await navigator.clipboard.writeText(f); toast(t('FEN скопирован')); }catch(e){ $('#afen').value=f; $('#afen').select(); toast(t('Выдели и скопируй вручную')); } });
  render();
}
function validFen(f){ if(typeof f!=='string'||f.length>100) return false; try{ const v=new Chess().validate_fen(f); return !!(v&&v.valid); }catch(e){ return false; } }
