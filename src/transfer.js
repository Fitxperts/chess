/* Перенос прогресса ссылкой: https://…/#progress=1.<сжатые данные>. Всё лежит в части после «#»: браузер её на сервер
   не отправляет, регистрации нет. Чужая ссылка ничего не меняет без вопроса, содержимое проходит sanitizeState. */
const TRANSFER_MAX=2e6;
const b64u=u8=>{ let s=''; for(let i=0;i<u8.length;i+=8192) s+=String.fromCharCode(...u8.subarray(i,i+8192)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
const unb64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
/* прогнать байты через поток; больше предела — ошибка (маленькая ссылка не должна развернуться в гигабайты) */
async function pipeBytes(u8,stream){
  const rd=new Blob([u8]).stream().pipeThrough(stream).getReader(), parts=[]; let n=0;
  for(;;){ const {done,value}=await rd.read(); if(done) break; n+=value.length; if(n>TRANSFER_MAX){ await rd.cancel(); throw new Error('too big'); } parts.push(value); }
  const out=new Uint8Array(n); let at=0; for(const p of parts){ out.set(p,at); at+=p.length; } return out;
}
async function progressLink(){
  const raw=new TextEncoder().encode(JSON.stringify({app:'vslepuyu',v:1,state:S}));
  const body=window.CompressionStream?'1.'+b64u(await pipeBytes(raw,new CompressionStream('gzip'))):'0.'+b64u(raw);
  return location.origin+'/#progress='+body;
}
/* состояние из ссылки или null */
async function progressFromLink(text){
  const m=String(text).match(/#progress=([01])\.([\w-]+)/); if(!m||m[2].length>TRANSFER_MAX) return null;
  try{
    let u8=unb64u(m[2]); if(m[1]==='1') u8=await pipeBytes(u8,new DecompressionStream('gzip'));
    const d=JSON.parse(new TextDecoder().decode(u8)); return isObj(d)&&d.app==='vslepuyu'&&isObj(d.state)?d.state:null;
  }catch(e){ return null; }
}
async function takeProgress(text){
  const st=await progressFromLink(text);
  if(!st){ toast(t('В ссылке нет прогресса «Вслепую» или она обрезана')); return; }
  askConfirm(t('Заменить прогресс на этом устройстве прогрессом из ссылки?'),t('Заменить'),()=>{ S=sanitizeState(st); save(); applyLang(); applyLook(); toast(t('Прогресс загружен')); home(); });
}
function transferFromHash(){
  if(!/^#progress=/.test(location.hash)) return;
  const h=location.hash; try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){ /* адрес останется — не мешает */ }
  takeProgress(h);
}
async function copyProgressLink(){
  let link; try{ link=await progressLink(); }catch(e){ toast(t('Не получилось собрать ссылку — сохрани файл')); return; }
  try{ await navigator.clipboard.writeText(link); toast(link.length>4000?t('Ссылка скопирована, но она длинная: в сообщение Telegram не поместится. Отправь почтой или сохрани файл.'):t('Ссылка скопирована. Отправь её себе и открой на другом устройстве.')); }
  catch(e){
    const ov=overlay(`<div class="card dlg"><p class="dlgt">${t('Скопируй ссылку и открой её на другом устройстве.')}</p><textarea id="tlink" rows="4" readonly style="width:100%"></textarea><button class="btn wide" data-n>${t('Понятно')}</button></div>`);
    const a=ov.querySelector('#tlink'); a.value=link; a.focus(); a.select(); ov.querySelector('[data-n]').onclick=()=>ov.remove();
  }
}
/* в установленном приложении на iPhone своё хранилище: ссылку вставляют внутри него */
function pasteProgressLink(){
  const ov=overlay(`<div class="card dlg"><p class="dlgt">${t('Вставь ссылку с прогрессом')}</p><textarea id="tpaste" rows="4" style="width:100%" aria-label="${t('Вставь ссылку с прогрессом')}"></textarea><div class="row"><button class="btn primary wide" data-y>${t('Загрузить')}</button><button class="btn wide" data-n>${t('Отмена')}</button></div></div>`);
  ov.querySelector('[data-n]').onclick=()=>ov.remove();
  ov.querySelector('[data-y]').onclick=()=>{ const v=ov.querySelector('#tpaste').value; ov.remove(); takeProgress(v); };
  ov.querySelector('#tpaste').focus();
}
