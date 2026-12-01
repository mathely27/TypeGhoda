// Original procedural arcade music and SFX. No external audio downloads.
class GameAudio {
  constructor(){this.music=true;this.sfx=true;this.context=null;this.step=0;this.next=0;this.racing=false;this.hoofAt=0;}
  unlock(){
    if(!this.context){this.context=new (window.AudioContext||window.webkitAudioContext)();this.master=this.context.createGain();this.master.gain.value=.36;this.master.connect(this.context.destination);this.musicBus=this.context.createGain();this.musicBus.gain.value=.26;this.musicBus.connect(this.master);this.fxBus=this.context.createGain();this.fxBus.gain.value=.5;this.fxBus.connect(this.master);this.next=this.context.currentTime+.05;this.interval=setInterval(()=>this.schedule(),80);}
    this.context.resume();
  }
  tone(freq,time,duration=.08,type='square',volume=.1,bus=this.fxBus){if(!this.context||!bus)return;const o=this.context.createOscillator(),g=this.context.createGain();o.type=type;o.frequency.setValueAtTime(freq,time);g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(volume,time+.004);g.gain.exponentialRampToValueAtTime(.001,time+duration);o.connect(g);g.connect(bus);o.start(time);o.stop(time+duration+.01);}
  noise(time,duration,volume,bus){if(!this.context)return;const buffer=this.context.createBuffer(1,this.context.sampleRate*duration,this.context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);const source=this.context.createBufferSource(),g=this.context.createGain(),filter=this.context.createBiquadFilter();source.buffer=buffer;filter.type='highpass';filter.frequency.value=3000;g.gain.value=volume;source.connect(filter);filter.connect(g);g.connect(bus);source.start(time);}
  schedule(){if(!this.context)return;const now=this.context.currentTime;if(this.next<now)this.next=now+.02;while(this.next<now+.18){if(this.music&&!document.hidden){const bass=[110,110,130.81,98][Math.floor(this.step/16)%4];const notes=[1,1.5,2,2.5,2,1.5,3,2];this.tone(bass*notes[this.step%8]*2,this.next,.11,'triangle',.12,this.musicBus);if(this.step%4===0){this.tone(bass,this.next,.19,'sawtooth',.055,this.musicBus);this.tone(62,this.next,.09,'sine',.18,this.musicBus);}if(this.step%8===4)this.noise(this.next,.07,.06,this.musicBus);this.noise(this.next,.025,.025,this.musicBus);}this.step++;this.next+=60/142/4;}}
  effect(name,value=0){if(!this.sfx||!this.context)return;const t=this.context.currentTime;
    if(name==='key')this.tone(420+value%7*65,t,.035,'square',.065);
    if(name==='wrong'){this.tone(120,t,.12,'sawtooth',.12);this.tone(90,t+.05,.1,'square',.07);}
    if(name==='word'){this.tone(740,t,.05,'triangle',.11);this.tone(990,t+.045,.07,'triangle',.08);}
    if(name==='combo')[660,880,1320].forEach((f,i)=>this.tone(f,t+i*.055,.1,'square',.09));
    if(name==='ui')this.tone(550,t,.045,'triangle',.11);
    if(name==='count')this.tone(400,t,.11,'square',.12);
    if(name==='go')[660,880,1320].forEach((f,i)=>this.tone(f,t+i*.055,.16,'square',.1));
    if(name==='win')[523,659,784,1047,1319].forEach((f,i)=>this.tone(f,t+i*.12,.25,'square',.1));
    if(name==='lose')[440,349,294,220].forEach((f,i)=>this.tone(f,t+i*.14,.2,'triangle',.12));
  }
  hoof(speed){if(!this.sfx||!this.context)return;const now=this.context.currentTime;if(now<this.hoofAt)return;this.hoofAt=now+Math.max(.075,.19-speed*.0007);this.tone(90+Math.random()*35,now,.045,'triangle',.14);this.noise(now,.025,.025,this.fxBus);}
  toggleMusic(){this.unlock();this.music=!this.music;return this.music;}
  toggleSfx(){this.unlock();this.sfx=!this.sfx;return this.sfx;}
}
export const audio=new GameAudio();
