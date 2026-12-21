/* ============================== Telegram Mini App ==============================
   Свой мост к клиенту Telegram без чужого скрипта (CSP: только свой сервер):
   мобильные клиенты — window.TelegramWebviewProxy.postEvent, Telegram Web — postMessage родителю.
   События от клиента приходят в window.Telegram.WebView.receiveEvent (мобильные) или message (веб). */
const TG = { on:false, platform:'', lang:'', handlers:Object.create(null) };
function tgParams(){
  try{ return new URLSearchParams((location.hash||'').slice(1)); }catch(e){ return new URLSearchParams(''); }
}
function tgPost(name,data){
  if(!TG.on) return;
  try{
    const d=data===undefined?'':JSON.stringify(data);
    if(window.TelegramWebviewProxy&&window.TelegramWebviewProxy.postEvent) window.TelegramWebviewProxy.postEvent(name,d);
    else if(window.external&&typeof window.external.notify==='function') window.external.notify(JSON.stringify({eventType:name,eventData:data}));
    else if(window.parent&&window.parent!==window) window.parent.postMessage(JSON.stringify({eventType:name,eventData:data}),'https://web.telegram.org');
  }catch(e){ /* клиент Telegram не ответил — приложение работает и без моста */ }
}
function tgReceive(name,data){ const h=TG.handlers[name]; if(h) try{ h(data); }catch(e){ /* обработчик не должен ронять страницу */ } }
function tgInit(){
  const p=tgParams();
  const proxy=!!(window.TelegramWebviewProxy&&window.TelegramWebviewProxy.postEvent);
  TG.on=proxy||p.has('tgWebAppPlatform')||p.has('tgWebAppData');
  if(!TG.on) return;
  TG.platform=p.get('tgWebAppPlatform')||'';
  try{ const u=JSON.parse(new URLSearchParams(p.get('tgWebAppData')||'').get('user')||'{}'); TG.lang=String(u.language_code||'').slice(0,2); }catch(e){ TG.lang=''; }
  window.Telegram=window.Telegram||{}; window.Telegram.WebView={receiveEvent:tgReceive};
  window.addEventListener('message',e=>{
    if(e.origin!=='https://web.telegram.org') return;
    try{ const m=typeof e.data==='string'?JSON.parse(e.data):e.data; if(m&&m.eventType) tgReceive(m.eventType,m.eventData); }catch(err){ /* чужое сообщение */ }
  });
  TG.handlers.back_button_pressed=()=>{ const b=document.getElementById('back'); if(b) b.click(); };
  document.documentElement.classList.add('tg');
  tgPost('web_app_set_header_color',{color:'#0C1222'});
  tgPost('web_app_set_background_color',{color:'#0C1222'});
  tgPost('web_app_setup_swipe_behavior',{allow_vertical_swipe:false});
  tgPost('web_app_expand');
  tgPost('web_app_ready');
}
/* после каждого экрана: системная кнопка «Назад» Telegram ведёт туда же, куда наша */
function tgAfterScreen(){ if(TG.on) tgPost('web_app_setup_back_button',{is_visible:!!document.getElementById('back')}); }
function tgHaptic(kind){ if(TG.on) tgPost('web_app_trigger_haptic_feedback',kind==='ok'||kind==='bad'?{type:'notification',notification_type:kind==='ok'?'success':'error'}:{type:'impact',impact_style:'light'}); }

/* ссылки из бота и «поделиться»: ?open=storm | daily | catalog | pz.<раздел>.<тема>.<id>; ?lang=ru|en|uz */
function openFromLink(){
  let q; try{ q=new URLSearchParams(location.search); }catch(e){ return false; }
  const o=q.get('open')||'';
  if(o) try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){ /* адрес не меняется — не важно */ }
  if(o==='storm'){ stormSetup(); return true; }
  if(o==='daily'){ dailyPuzzle(); return true; }
  if(o==='catalog'){ catalogScreen(); return true; }
  if(o==='analysis'){ analysisScreen(); return true; }
  if(o==='learn'){ coursesScreen(); return true; }
  if(o==='game'){ if(S.cur) startGame(S.cur); else gameSetup(); return true; }
  if(o==='install'){ home(); setTimeout(pwaOfferNow,600); return true; }
  const m=/^pz\.([a-z]{1,12})\.([a-z0-9-]{1,16})\.([A-Za-z0-9_-]{1,20})$/.exec(o);
  if(m&&m[2]==='rules'){ courseScreen(); return true; }   // задания курса открываются только из урока
  if(m&&findTopic(m[1],m[2])){
    loadSection(m[1]).then(tps=>{
      const items=tps[m[2]]||[]; const i=items.findIndex(x=>x.id===m[3]);
      if(i<0){ catalogScreen(m[1]); return; }
      playList(items,i,{sec:m[1],tid:m[2]});
    }).catch(()=>home());
    return true;
  }
  return false;
}
function linkLang(){ try{ const l=new URLSearchParams(location.search).get('lang'); return ['ru','en','uz'].includes(l)?l:''; }catch(e){ return ''; } }
