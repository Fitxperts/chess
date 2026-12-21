/* ============================== установка на телефон и работа без сети ==============================
   Chrome на Android ставит настоящее приложение (WebAPK, своя иконка без значка браузера), когда установку
   запускают через его окно «Установить» — событие beforeinstallprompt. Пункт меню «Добавить на главный экран»,
   встроенные браузеры Telegram/Instagram и браузеры вроде Mi или Яндекса дают только ярлык сайта.
   Поэтому: своя кнопка «Установить» → системное окно Chrome; где его нет — подсказка, как открыть в Chrome
   (Android) или Safari (iPhone) и поставить оттуда. */
const PWA = { prompt:null, installed:false, offline:null, persist:null };

function pwaStandalone(){
  try{ return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true; }catch(e){ return false; }
}
function pwaPlatform(){
  const ua=navigator.userAgent||'';
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const android=/Android/.test(ua);
  // встроенные браузеры приложений: ставить из них нельзя
  const inapp=TG.on||/Telegram|Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|; wv\)/.test(ua);
  const chrome=android&&/Chrome\/\d/.test(ua)&&!/SamsungBrowser|MiuiBrowser|XiaoMi|YaBrowser|OPR\/|EdgA|UCBrowser|HeyTapBrowser|Firefox/.test(ua)&&!inapp;
  const safari=ios&&/Safari/.test(ua)&&!/CriOS|FxiOS|EdgiOS|YaBrowser/.test(ua)&&!inapp;
  return {ios,android,inapp,chrome,safari,samsung:/SamsungBrowser/.test(ua)};
}
/* показывать ли предложение установить: не в приложении, не в Telegram Mini App */
function pwaCanOffer(){ return !pwaStandalone()&&!PWA.installed&&!TG.on; }

function pwaInit(){
  window.addEventListener('beforeinstallprompt',e=>{
    e.preventDefault(); PWA.prompt=e;
    const b=document.getElementById('install'); if(b) b.hidden=false;
  });
  window.addEventListener('appinstalled',()=>{
    PWA.installed=true; PWA.prompt=null; hit('install');
    const b=document.getElementById('installBar'); if(b) b.remove();
    toast(t('Приложение установлено. Открывай «Вслепую» с главного экрана — работает и без интернета.'));
  });
  if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost')){
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>pwaOfflineCheck()).catch(()=>{ /* без офлайна страница всё равно работает */ });
    });
    navigator.serviceWorker.addEventListener('controllerchange',()=>pwaOfflineCheck());
  }
  // просим браузер не стирать скачанное для офлайна при нехватке места
  try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persisted().then(p=>p||navigator.storage.persist()).then(p=>{ PWA.persist=p; }).catch(()=>{}); }catch(e){ /* не поддерживается */ }
}

/* спрашиваем сервис-воркер, всё ли скачано для работы без сети; он же докачивает недостающее */
function pwaOfflineCheck(){
  const sw=navigator.serviceWorker&&navigator.serviceWorker.controller;
  if(!sw) return Promise.resolve(null);
  return new Promise(res=>{
    const ch=new MessageChannel(); const to=setTimeout(()=>res(null),5000);
    ch.port1.onmessage=e=>{ clearTimeout(to); PWA.offline=!!(e.data&&e.data.ok); const el=document.getElementById('offst'); if(el) el.innerHTML=pwaOfflineText(); res(e.data); };
    try{ sw.postMessage({type:'offline-status'},[ch.port2]); }catch(e){ clearTimeout(to); res(null); }
  });
}
function pwaOfflineText(){
  if(PWA.offline===true) return `✅ ${t('Работает без интернета: движок, все задачи и курсы уже на телефоне.')}`;
  if(PWA.offline===false) return `⏳ ${t('Скачиваю всё для работы без интернета… Не закрывай страницу минуту.')}`;
  return t('Открой один раз с интернетом — после этого тренажёр работает и в режиме полёта.');
}

/* полоса на главной: одна строка и кнопка */
function pwaBarHTML(){
  if(!pwaCanOffer()) return '';
  return `<div class="instbar" id="installBar"><span>${t('Поставь как приложение: своя иконка, работает без интернета.')}</span><button class="btn primary sm" id="instGo">${t('Установить')}</button></div>`;
}
function pwaBindBar(){ on('instGo','click',pwaInstall); }

async function pwaInstall(){
  const P=pwaPlatform();
  if(PWA.prompt){
    // окно установки Chrome открывается только по нажатию человека; событие одноразовое — сбрасываем после показа
    const e=PWA.prompt;
    try{ await e.prompt(); PWA.prompt=null; await e.userChoice; return; }catch(err){ /* окно не открылось — покажем подсказку */ }
  }
  pwaHelp(P);
}
function pwaHelp(P){
  P=P||pwaPlatform();
  const url='https://'+location.host+'/?pwa=1';
  let steps;
  if(P.inapp&&P.android) steps=`<p>${t('Здесь встроенный браузер — из него получится только ярлык. Открой тренажёр в Chrome и нажми «Установить» там.')}</p>
      <a class="btn primary wide" href="intent://${location.host}/?open=install#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end">${t('Открыть в Chrome')}</a>`;
  else if(P.inapp) steps=`<p>${t('Здесь встроенный браузер. Нажми «…» или «Поделиться» → «Открыть в Safari», а там — установка.')}</p>`;
  else if(P.ios&&!P.safari) steps=`<p>${t('На iPhone ставить можно только из Safari. Открой эту страницу в Safari.')}</p>`;
  else if(P.ios) steps=`<ol class="steps"><li>${t('Нажми «Поделиться» внизу экрана (квадрат со стрелкой).')}</li><li>${t('Выбери «На экран „Домой“».')}</li><li>${t('Нажми «Добавить». Иконка «Вслепую» появится на главном экране.')}</li></ol>`;
  else if(P.android&&!P.chrome&&!P.samsung) steps=`<p>${t('Этот браузер ставит только ярлык сайта. Настоящее приложение ставит Chrome.')}</p>
      <a class="btn primary wide" href="intent://${location.host}/?open=install#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end">${t('Открыть в Chrome')}</a>`;
  else if(P.android) steps=`<ol class="steps"><li>${t('Нажми меню браузера ⋮ (три точки справа вверху).')}</li><li>${t('Выбери «Установить приложение». Если там только «Добавить на главный экран» — выбери его, а затем «Установить».')}</li><li>${t('Если Chrome всё равно создаёт ярлык со значком браузера: Настройки телефона → Приложения → Chrome → Разрешения → «Ярлыки на рабочем столе» — включи и повтори.')}</li></ol>`;
  else steps=`<p>${t('В Chrome или Edge нажми значок установки в адресной строке (монитор со стрелкой) или меню → «Установить приложение».')}</p>`;
  const box=document.createElement('div'); box.className='modal'; box.id='instHelp';
  box.innerHTML=`<div class="card"><h3>${t('Установить «Вслепую»')}</h3>${steps}<button class="btn wide" id="instClose" style="margin-top:12px">${t('Понятно')}</button></div>`;
  document.body.appendChild(box);
  const close=()=>box.remove();
  box.addEventListener('click',e=>{ if(e.target===box) close(); });
  document.getElementById('instClose').onclick=close;
}
/* карточка в настройках */
function pwaSettingsHTML(){
  const inst=pwaStandalone()||PWA.installed;
  return `<h3>${t('Приложение и офлайн')}</h3><div class="card">
    <p class="small" id="offst">${pwaOfflineText()}</p>
    ${inst?`<p class="muted small">${t('Открыто как приложение.')}</p>`:TG.on?`<p class="muted small">${t('В Telegram тренажёр открывается внутри чата. Чтобы поставить как приложение, открой ссылку в Chrome или Safari.')}</p>`:`<button class="btn sm wide" id="s_inst">📲 ${t('Установить как приложение')}</button>`}
  </div>`;
}
/* пришли из встроенного браузера по «Открыть в Chrome»: одно окно с кнопкой — системная установка требует нажатия */
function pwaOfferNow(){
  if(!pwaCanOffer()) return;
  const box=document.createElement('div'); box.className='modal'; box.id='instAsk';
  box.innerHTML=`<div class="card"><h3>${t('Установить «Вслепую»')}</h3><p>${t('Поставь как приложение: своя иконка, работает без интернета.')}</p><div class="row"><button class="btn primary wide" id="instYes">${t('Установить')}</button><button class="btn wide" id="instNo">${t('Не сейчас')}</button></div></div>`;
  document.body.appendChild(box);
  document.getElementById('instYes').onclick=()=>{ box.remove(); pwaInstall(); };
  document.getElementById('instNo').onclick=()=>box.remove();
}
function pwaBindSettings(){ on('s_inst','click',pwaInstall); pwaOfflineCheck(); }
