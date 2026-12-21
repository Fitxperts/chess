/* Звуки: ход, взятие, шах, верно, неверно, конец партии. Синтез WebAudio — файлов нет, работает без сети.
   Выключаются в настройках (S.settings.sound). */
const Sound={ ctx:null,
  enabled(){ return !!(S&&S.settings&&S.settings.sound); },
  ac(){
    if(this.ctx===false) return null;
    if(!this.ctx){ const AC=window.AudioContext||window.webkitAudioContext; if(!AC){ this.ctx=false; return null; } try{ this.ctx=new AC(); }catch(e){ this.ctx=false; return null; } }
    if(this.ctx.state==='suspended'){ try{ this.ctx.resume(); }catch(e){ /* проснётся при следующем касании */ } }
    return this.ctx;
  },
  tone(freq,start,dur,type,vol){
    const c=this.ctx, o=c.createOscillator(), g=c.createGain(), t0=c.currentTime+start;
    o.type=type; o.frequency.setValueAtTime(freq,t0);
    g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(vol,t0+0.008); g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0+dur+0.02);
  },
  /* стук фигуры о доску: короткий шум через фильтр */
  knock(start,freq,vol){
    const c=this.ctx, n=Math.floor(c.sampleRate*0.05), buf=c.createBuffer(1,n,c.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
    const src=c.createBufferSource(), f=c.createBiquadFilter(), g=c.createGain(); src.buffer=buf; f.type='bandpass'; f.frequency.value=freq; f.Q.value=1.2; g.gain.value=vol;
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(c.currentTime+start);
  },
  play(kind){
    if(!this.enabled()) return;
    const c=this.ac(); if(!c) return;
    try{
      if(kind==='move'){ this.knock(0,900,0.9); this.tone(180,0,0.06,'sine',0.12); }
      else if(kind==='capture'){ this.knock(0,1400,1); this.knock(0.045,700,0.8); this.tone(140,0,0.09,'sine',0.16); }
      else if(kind==='check'){ this.knock(0,900,0.9); this.tone(880,0.03,0.12,'triangle',0.10); this.tone(1174,0.12,0.16,'triangle',0.09); }
      else if(kind==='ok'){ this.tone(660,0,0.09,'sine',0.11); this.tone(990,0.08,0.14,'sine',0.10); }
      else if(kind==='bad'){ this.tone(220,0,0.12,'triangle',0.12); this.tone(165,0.1,0.18,'triangle',0.11); }
      else if(kind==='end'){ this.tone(523,0,0.14,'sine',0.11); this.tone(659,0.13,0.14,'sine',0.11); this.tone(784,0.26,0.26,'sine',0.11); }
      else if(kind==='tap'){ this.knock(0,1100,0.5); }
    }catch(e){ /* звук необязателен */ }
  },
  /* ход из chess.js: взятие, шах или обычный стук */
  move(mv){ if(!mv) return; this.play(/[+#]/.test(mv.san||'')?'check':(mv.captured||/x/.test(mv.san||''))?'capture':'move'); }
};
/* отклик на ответ: вибрация Telegram + звук */
function buzz(kind){ tgHaptic(kind); Sound.play(kind); }
