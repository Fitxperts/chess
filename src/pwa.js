/* Установка как приложение и работа без сети.
   Android/Chrome/Edge: ловим beforeinstallprompt и показываем свою кнопку «Установить» — так ставится настоящее
   приложение со своим значком, а не ярлык сайта. iPhone и встроенные браузеры (Telegram, Instagram) этого события
   не дают — там показываем честную инструкцию. Состояние «всё ли скачано для режима полёта» спрашиваем у сервис-воркера. */
const PWA={ ev:null, installed:false, reg:null, hadController:false, status:null };
function pwaStandalone(){ try{ return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true; }catch(e){ return false; } }
function pwaPlatform(){ const ua=navigator.userAgent||''; if(/iphone|ipad|ipod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)) return 'ios'; return /android/i.test(ua)?'android':'desk'; }
function pwaInApp(){ return TG.on||/Telegram|Instagram|FBAN|FBAV|MicroMessenger|; wv\)/i.test(navigator.userAgent||''); }
function pwaSupported(){ return 'serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'); }
function pwaDismissed(){ try{ return Date.now()-(+localStorage.getItem('vslepuyu_inst_no')||0) < 7*864e5; }catch(e){ return false; } }
function pwaInit(){
  window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); PWA.ev=e; pwaRefresh(); });
  window.addEventListener('appinstalled',()=>{ PWA.ev=null; PWA.installed=true; pwaRefresh(); toast(t('Приложение установлено — значок на главном экране')); });
  if(!pwaSupported()) return;
  PWA.hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(PWA.hadController) pwaUpdateBar(); PWA.hadController=true; });
  const reg=()=>{ navigator.serviceWorker.register('/sw.js').then(r=>{ PWA.reg=r; }).catch(()=>{ /* офлайн-режим необязателен */ }); };
  if(document.readyState==='complete') reg(); else window.addEventListener('load',reg);
  // прошлый раз набор скачался не целиком — тихо докачать
  setTimeout(()=>{ if(navigator.onLine!==false) pwaAsk('status').then(s=>{ if(s&&s.cached<s.total) pwaAsk('fill'); }); },8000);
}
/* спросить сервис-воркер: сколько файлов из нужных без сети уже скачано; type 'fill' — докачать */
function pwaAsk(type){
  return new Promise(res=>{
    if(!pwaSupported()){ res(null); return; }
    const to=setTimeout(()=>res(null),type==='fill'?60000:4000);
    navigator.serviceWorker.ready.then(r=>{
      const sw=r.active; if(!sw){ clearTimeout(to); res(null); return; }
      const ch=new MessageChannel(); ch.port1.onmessage=e=>{ clearTimeout(to); PWA.status=e.data; res(e.data); };
      sw.postMessage({type},[ch.port2]);
    }).catch(()=>{ clearTimeout(to); res(null); });
  });
}
function pwaCanOffer(){ return !pwaStandalone()&&!PWA.installed&&(!!PWA.ev||pwaPlatform()!=='desk'); }
/* плашка на главной */
function pwaBarHTML(){
  if(!pwaCanOffer()||pwaDismissed()) return '';
  return `<div class="instbar" id="instbar"><img src="/icon-192.png" alt="" width="36" height="36"><div class="ib"><b>${t('Поставь как приложение')}</b><span>${t('Свой значок, работает без сети')}</span></div><button class="btn primary sm" id="inst">${t('Установить')}</button><button class="icon" id="instx" aria-label="${t('Скрыть')}">✕</button></div>`;
}
function pwaBindBar(){
  on('inst','click',pwaInstall);
  on('instx','click',()=>{ try{ localStorage.setItem('vslepuyu_inst_no',String(Date.now())); }catch(e){ /* не запомнится — не страшно */ } const b=$('#instbar'); if(b) b.remove(); });
}
function pwaRefresh(){
  const slot=$('#instslot'); if(slot){ slot.innerHTML=pwaBarHTML(); pwaBindBar(); }
  const card=$('#pwacard'); if(card){ card.outerHTML=pwaSettingsHTML(); pwaBindSettings(); }
}
async function pwaInstall(){
  if(PWA.ev){
    const ev=PWA.ev; PWA.ev=null;
    try{ ev.prompt(); const ch=await ev.userChoice; if(ch&&ch.outcome==='accepted'){ PWA.installed=true; } }catch(e){ pwaHelp(); }
    pwaRefresh(); return;
  }
  pwaHelp();
}
function pwaHelp(){
  const pf=pwaPlatform(); let steps;
  if(pwaInApp()) steps=`<p>${t('Внутри Telegram и других приложений установка недоступна.')}</p><ol><li>${t('Нажми меню ⋮ или ⋯ в углу и выбери «Открыть в браузере».')}</li><li>${t('В Chrome (Android) или Safari (iPhone) снова нажми «Установить».')}</li></ol>`;
  else if(pf==='ios') steps=`<ol><li>${t('Открой эту страницу в Safari.')}</li><li>${t('Нажми «Поделиться» — квадрат со стрелкой внизу экрана.')}</li><li>${t('Выбери «На экран „Домой“» и нажми «Добавить».')}</li></ol>`;
  else if(pf==='android') steps=`<ol><li>${t('Открой меню браузера — три точки в углу.')}</li><li>${t('Выбери «Добавить на главный экран», затем «Установить».')}</li><li>${t('Не выбирай «Создать ярлык»: это закладка со значком браузера, а не приложение.')}</li></ol><p class="muted small">${t('Пункта «Установить» нет — открой страницу в Chrome: не каждый браузер умеет ставить приложения.')}</p>`;
  else steps=`<p>${t('В Chrome или Edge нажми значок установки в адресной строке или меню → «Установить приложение».')}</p>`;
  const ov=overlay(`<div class="card dlg"><h3>${t('Установить «Вслепую»')}</h3>${steps}<button class="btn wide" data-n>${t('Понятно')}</button></div>`);
  ov.querySelector('[data-n]').onclick=()=>ov.remove();
  ov.addEventListener('click',e=>{ if(e.target===ov) ov.remove(); });
}
function pwaOfflineText(s){
  if(!pwaSupported()) return t('Этот браузер не умеет работать без сети. Открой в Chrome или Safari.');
  if(!s) return t('Проверяю, всё ли скачано для работы без сети…');
  if(s.cached>=s.total) return t('Всё скачано: тренажёр, задачи и движок работают без сети, в том числе в режиме полёта.');
  return t('Для работы без сети скачано {a} из {n} файлов.',{a:s.cached,n:s.total});
}
/* карточка в настройках */
function pwaSettingsHTML(){
  const inst=pwaStandalone()||PWA.installed, s=PWA.status;
  return `<div id="pwacard"><h3>${t('Приложение и работа без сети')}</h3><div class="card">
    <p class="small" id="offst">${pwaOfflineText(s)}</p>
    ${s&&s.cached<s.total?`<button class="btn sm wide" id="s_fill">⬇ ${t('Скачать для работы без сети')}</button>`:''}
    ${inst?`<p class="muted small">${t('Открыто как приложение.')}</p>`:`<button class="btn sm wide" id="s_inst">${t('Установить как приложение')}</button>`}
  </div></div>`;
}
function pwaBindSettings(){
  on('s_inst','click',pwaInstall);
  on('s_fill','click',async()=>{ const b=$('#s_fill'); if(b){ b.disabled=true; b.textContent=t('Скачиваю…'); } const s=await pwaAsk('fill'); if(!s) toast(t('Не получилось скачать — проверь сеть')); pwaRefresh(); });
  if(!PWA.status) pwaAsk('status').then(s=>{ const el=$('#offst'); if(el&&s) pwaRefresh(); });
}
function pwaUpdateBar(){
  if($('#updbar')) return;
  const el=document.createElement('div'); el.className='updbar'; el.id='updbar'; el.setAttribute('role','status');
  el.innerHTML=`<span>${t('Вышло обновление тренажёра')}</span><button class="btn primary sm" id="updgo">${t('Обновить')}</button>`;
  document.body.appendChild(el);
  $('#updgo').onclick=()=>location.reload();
}
