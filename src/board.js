/* Доска: векторные фигуры, цвета, стрелки, меню доски, перетаскивание фигур, конфетти.
   Фигуры — набор Colin M.L. Burnett (Wikimedia Commons, лицензия BSD), спрайт src/pieces.svg. */
const BOARD_THEMES=[['night','Ночь'],['wood','Дерево'],['green','Зелёная'],['grey','Серая']];
function pieceSpan(p){ return `<span class="pc ${p.color}" aria-hidden="true"><svg viewBox="0 0 45 45"><use href="#p-${p.color}${p.type}"/></svg></span>`; }
function applyLook(){ const d=document.documentElement; d.dataset.board=S.settings.board; d.dataset.theme=S.settings.theme; }
/* центр поля в координатах 0..8 */
function sqXY(s,flip){ const f=FILES.indexOf(s[0]), r=+s[1]-1; return flip?[7-f+.5, r+.5]:[f+.5, 7-r+.5]; }
function arrowsSVG(list,flip){
  if(!list||!list.length) return '';
  return `<svg class="arrows" viewBox="0 0 8 8" aria-hidden="true">${list.map(([a,b,c])=>{
    const [x1,y1]=sqXY(a,flip), [x2,y2]=sqXY(b,flip); const L=Math.hypot(x2-x1,y2-y1)||1, ux=(x2-x1)/L, uy=(y2-y1)/L;
    const hx=x2-ux*.42, hy=y2-uy*.42, w=.24;
    return `<g class="ar ${c||'best'}"><line x1="${(x1+ux*.12).toFixed(2)}" y1="${(y1+uy*.12).toFixed(2)}" x2="${hx.toFixed(2)}" y2="${hy.toFixed(2)}"/><polygon points="${x2.toFixed(2)},${y2.toFixed(2)} ${(hx-uy*w).toFixed(2)},${(hy+ux*w).toFixed(2)} ${(hx+uy*w).toFixed(2)},${(hy-ux*w).toFixed(2)}"/></g>`; }).join('')}</svg>`;
}
/* маленькая доска для карточек */
function miniBoard(fen){
  const g=new Chess(); if(!g.load(fen.split(' ').length<6?fen+' 0 1':fen)) return '';
  return `<span class="mini" aria-hidden="true">${boardHTML({get:s=>g.get(s),flip:false,coords:false,small:true})}</span>`;
}
/* темы без готовой позиции (правила, ходы фигур) — фигура вместо доски */
function topicIcon(p){ return `<span class="mini pi" aria-hidden="true">${pieceSpan({color:'w',type:p||'k'})}</span>`; }
/* меню доски: возможные ходы, звук, автопереход, конфетти, цвет доски */
function boardMenu(anchor,onChange,extra){
  const old=$('#bmenu'); if(old){ old.remove(); return; }
  const st=S.settings, sw=(k,x)=>`<label class="sw">${x}<input type="checkbox" data-k="${k}" ${st[k]?'checked':''}></label>`;
  const m=document.createElement('div'); m.id='bmenu'; m.className='bmenu card'; m.setAttribute('role','menu');
  m.innerHTML=`${sw('dots',t('Показывать возможные ходы'))}${sw('sound',t('Звук'))}${extra==='solve'?sw('autonext',t('Сразу следующая задача'))+sw('confetti',t('Конфетти')):''}
    <div class="fl">${t('Цвет доски')}</div><div class="bthemes">${BOARD_THEMES.map(([k,x])=>`<button class="bth ${k}${st.board===k?' on':''}" data-b="${k}" aria-label="${t(x)}" title="${t(x)}"><i></i><i></i><i></i><i></i></button>`).join('')}</div>`;
  document.body.appendChild(m);
  const r=anchor.getBoundingClientRect(), w=Math.min(290,innerWidth-20);
  m.style.width=w+'px'; m.style.left=Math.max(10,Math.min(r.right-w,innerWidth-w-10))+'px';
  const h=m.offsetHeight; m.style.top=(r.bottom+h+8<innerHeight?r.bottom+6:Math.max(10,r.top-h-6))+'px';
  m.querySelectorAll('input').forEach(i=>{ i.onchange=()=>{ st[i.dataset.k]=i.checked; save(); if(i.dataset.k==='sound') Sound.play('move'); onChange&&onChange(); }; });
  m.querySelectorAll('.bth').forEach(b=>{ b.onclick=()=>{ st.board=b.dataset.b; save(); applyLook(); m.querySelectorAll('.bth').forEach(x=>x.classList.toggle('on',x===b)); }; });
  const close=e=>{ if(e.type==='keydown'?e.key==='Escape':(!m.contains(e.target)&&!anchor.contains(e.target))) off(); };
  const off=()=>{ m.remove(); document.removeEventListener('pointerdown',close,true); document.removeEventListener('keydown',close,true); };
  document.addEventListener('pointerdown',close,true); document.addEventListener('keydown',close,true); cleanups.push(off);
}
/* перетаскивание: работает поверх обычных касаний — берём фигуру (касание поля «откуда»), отпускаем (касание поля «куда») */
let dragReset=()=>{};
function dragInit(){
  let d=null;
  dragReset=()=>{ d=null; document.querySelectorAll('.dragghost').forEach(x=>x.remove()); };
  const end=e=>{
    if(!d||e.pointerId!==d.id) return; const x=d; d=null;
    if(x.ghost){ x.ghost.remove(); if(x.src) x.src.classList.remove('drag'); }
    if(!x.moved||e.type==='pointercancel') return;
    const el=document.elementFromPoint(e.clientX,e.clientY), to=el&&el.closest('.board.click .sq');
    if(!to||to.closest('.board').id!==x.board||to.dataset.sq===x.sq) return;
    const q=s=>document.querySelector(`#${x.board} .sq[data-sq="${s}"]`);
    const target=to.dataset.sq; let a=q(x.sq); if(a&&!a.classList.contains('sel')&&!a.classList.contains('hl')) a.click();
    a=q(target); if(a) a.click();
  };
  document.addEventListener('pointerdown',e=>{
    if(d||e.button||!e.isPrimary) return; const pc=e.target.closest&&e.target.closest('.board.click .pc'); if(!pc) return;
    const sq=pc.closest('.sq'), b=pc.closest('.board'); if(!b.id) return;
    d={id:e.pointerId,sq:sq.dataset.sq,board:b.id,x:e.clientX,y:e.clientY,moved:false,html:pc.outerHTML,size:sq.offsetWidth};
  });
  document.addEventListener('pointermove',e=>{
    if(!d||e.pointerId!==d.id) return;
    if(!d.moved){ if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<6) return; d.moved=true;
      const g=document.createElement('div'); g.className='dragghost'; g.innerHTML=d.html; g.style.width=g.style.height=d.size*1.15+'px'; document.body.appendChild(g); d.ghost=g;
      d.src=document.querySelector(`#${d.board} .sq[data-sq="${d.sq}"]`); if(d.src) d.src.classList.add('drag'); }
    d.ghost.style.transform=`translate(${e.clientX-d.size*.575}px,${e.clientY-d.size*.575}px)`;
  });
  document.addEventListener('pointerup',end); document.addEventListener('pointercancel',end);
}
function confetti(){
  if(!S.settings.confetti||matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const c=document.createElement('div'); c.className='confetti'; c.setAttribute('aria-hidden','true');
  const col=['#9DB0FF','#E8C26A','#6FD3A5','#F07A6A','#EDE6D6'];
  c.innerHTML=Array.from({length:28},(_,i)=>`<i style="left:${(4+Math.random()*92).toFixed(1)}%;background:${col[i%5]};animation-delay:${(Math.random()*.25).toFixed(2)}s;--r:${Math.round(Math.random()*720-360)}deg;--x:${Math.round(Math.random()*120-60)}px"></i>`).join('');
  document.body.appendChild(c); setTimeout(()=>c.remove(),1900);
}
/* почему ход хорош: объяснение по самой позиции (g — уже после хода m), без движка и сети */
function explainMove(g,m){
  if(g.in_checkmate()) return t('Мат: королю некуда идти, шах не закрыть.');
  const p=g.fen().split(' '); p[1]=m.color; p[3]='-'; const own=new Chess(p.join(' '));   // что бьёт сходившая фигура
  const val={p:1,n:3,b:3,r:5,q:9,k:100}, me=m.promotion||m.piece;
  const hits=[...new Map(own.moves({square:m.to,verbose:true}).filter(x=>x.captured&&x.captured!=='p').map(x=>[x.to,x])).values()];
  const defended=sq=>{ const b=new Chess(p.join(' ')); b.remove(sq); b.put({type:'p',color:m.color},sq); const f=b.fen().split(' '); f[1]=m.color==='w'?'b':'w'; f[3]='-'; const c=new Chess(f.join(' ')); return c.moves({verbose:true}).some(x=>x.to===sq); };
  const good=hits.filter(x=>x.captured==='k'||val[x.captured]>val[me]||!defended(x.to)), names=good.map(x=>pname(x.captured)).join(', ');
  const out=[];
  if(m.promotion) out.push(t('Пешка дошла до конца и превратилась: {p}.',{p:pname(m.promotion)}));
  if(m.flags.includes('e')) out.push(t('Взятие на проходе.')); else if(m.captured) out.push(t('Взято: {p}.',{p:pname(m.captured)}));
  if(good.length>1) out.push(t('Двойной удар — под боем: {p}.',{p:names}));
  if(g.in_check()&&!hits.some(x=>x.captured==='k')) out.push(t('Вскрытый шах: бьёт фигура, стоявшая сзади.'));
  else if(g.in_check()&&good.length<2) out.push(t('Шах: соперник обязан отвечать на него, а не на другие угрозы.'));
  else if(good.length===1&&!g.in_check()) out.push(t('Нападение — под боем: {p}.',{p:names}));
  return out.join(' ')||t('Тихий ход: без шаха и взятия, но готовит следующий удар.');
}
