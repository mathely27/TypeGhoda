// Short authenticated requests work across Vercel workers; no external realtime provider or SDK.
export class GameConnection extends EventTarget{
  constructor(){super();this.id=crypto.randomUUID();this.closed=false;this.ready=false;this.room=null;this.raceId=null;this.finished=false;this.latestStart=0;this.offset=0;this.seq=0;this.pending=[];this.socialText='';this.socialEpoch=0;this.socialMutations=0;this.socialActive=false;this.waitingForRace=false;this.startingRace=null;this.timer=null;this.raceTimer=null;this.flushTimer=null;this.sending=null;this.polling=null;this.pollRaceBusy=false;this.ready3d=false;this.retry=0;queueMicrotask(()=>this.connect());
    this.onPageHide=()=>{if(!this.closed)fetch('/api/disconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:this.id,room:this.room}),keepalive:true}).catch(()=>{});};
    window.addEventListener('pagehide',this.onPageHide);
  }
  emit(name,data){this.dispatchEvent(new MessageEvent(name,{data:JSON.stringify(data)}));}
  async request(action,data={}){
    const before=Date.now(),epoch=this.socialEpoch;let response;
    try{response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:this.id,...data}),signal:AbortSignal.timeout(20000),cache:'no-store'});}catch{throw new Error('Could not reach the game. Retrying…');}
    let result;try{result=await response.json();}catch{throw new Error('Game update needed. Refresh this page.');}
    if(!response.ok){if(response.status===401&&result.error==='Please log in.'){this.emit('signedout',{});this.close();}const e=new Error(result.error||'Connection lost.');e.status=response.status;throw e;}
    if(result.serverNow)this.offset=((result.receivedAt||result.serverNow)+result.serverNow-before-Date.now())/2;
    result._socialEpoch=epoch;return result;
  }
  ingest(result){
    if(result.social&&(result._socialEpoch===undefined||result._socialEpoch===this.socialEpoch)){this.waitingForRace=(result.social.party?.members.length||0)>=2;const text=JSON.stringify(result.social);if(text!==this.socialText){this.socialText=text;this.emit('social',result.social);}}
    if(result.race&&result.race.room!==this.raceId&&result.race.start>=this.latestStart){clearTimeout(this.raceTimer);this.latestStart=result.race.start;this.room=this.raceId=result.race.room;this.finished=false;this.waitingForRace=false;this.seq=0;this.pending=[];this.emit('race',result.race);this.pollRace();}
    if(result.state)this.emit('state',result.state);
  }
  async connect(){
    if(this.closed)return;
    try{const result=await this.request('connect',{ready:this.ready3d});if(this.closed)return;this.ready=true;this.retry=0;this.emit('hello',{id:this.id});this.ingest(result);this.schedule();}
    catch(e){if(this.closed)return;this.onerror?.(e);this.timer=setTimeout(()=>this.connect(),Math.min(6000,1000*++this.retry));}
  }
  schedule(){clearTimeout(this.timer);if(!this.closed)this.timer=setTimeout(()=>this.sync(),this.room&&!this.finished?1800:this.waitingForRace?200:this.socialActive?350:1000);}
  setSocialActive(active){this.socialActive=active;clearTimeout(this.timer);if(active&&this.ready)this.sync();else this.schedule();}
  async sync(){
    if(this.closed)return;
    if(this.polling)return this.polling;
    this.polling=(async()=>{try{const result=await this.request('sync',{ready:this.ready3d});if(!this.closed){if(!this.ready){this.ready=true;this.emit('hello',{id:this.id,reconnected:true});}this.ingest(result);}}catch(e){this.ready=false;this.onerror?.(e);}finally{this.polling=null;this.schedule();}})();return this.polling;
  }
  startRace(action,data={}){
    if(this.startingRace)return this.startingRace;
    this.emit('starting',{active:true});
    this.startingRace=this.post(action,data).finally(()=>{this.startingRace=null;this.emit('starting',{active:false});});
    return this.startingRace;
  }
  async post(action,data={}){
    if(action==='profile')this.ready3d=this.ready3d||data.ready===true;
    if(action==='cancel'){const result=await this.request(action,{...data,room:this.room});this.room=null;this.finished=true;this.pending=[];clearTimeout(this.flushTimer);clearTimeout(this.raceTimer);return result;}
    const socialAction=action.startsWith('friends/')||action.startsWith('party/');
    if(!socialAction){const result=await this.request(action,data);this.ingest(result);return result;}
    const epoch=++this.socialEpoch;this.socialMutations++;
    try{
      const result=await this.request(action,data),uncontended=this.socialEpoch===epoch&&this.socialMutations===1;
      this.socialMutations--;result._socialEpoch=++this.socialEpoch;
      // Overlapping actions may each have an incomplete snapshot; reconcile once both finish.
      if(!uncontended)delete result.social;this.ingest(result);clearTimeout(this.timer);
      if(!this.socialMutations){if(result.social)this.schedule();else this.sync();}
      return result;
    }catch(error){this.socialMutations--;this.socialEpoch++;if(!this.socialMutations)this.sync();throw error;}
  }

  key(char){
    if(!this.room||this.finished)return;
    this.pending.push({seq:++this.seq,char,at:Math.round(Date.now()+this.offset)});
    if(!this.flushTimer&&!this.sending)this.flushTimer=setTimeout(()=>{this.flushTimer=null;this.flush().catch(()=>{});},70);
  }
  async flush(){
    clearTimeout(this.flushTimer);this.flushTimer=null;
    if(this.sending){await this.sending;if(this.pending.length)return this.flush();return;}
    if(!this.pending.length||!this.room||this.finished)return;
    const room=this.room,events=this.pending.slice(0,100);
    this.sending=(async()=>{
      try{
        const result=await this.request('key',{room,events});if(this.room!==room||this.closed)return;
        if(!Number.isSafeInteger(result.ack)||result.ack<0||result.ack>this.seq)throw new Error('Typing update not confirmed. Retrying…');
        this.pending=this.pending.filter(e=>e.seq>result.ack);this.typingError='';if(result.ended)this.pending=[];
      }catch(e){
        if(this.room!==room||this.closed||this.finished)return;
        const message=e.status===400?'Syncing typing…':e.message;
        if(e.status!==401&&message!==this.typingError){this.typingError=message;this.emit('notice',{message});}
        // Keep the original sequence numbers until the server confirms them.
        throw e;
      }finally{
        this.sending=null;
        if(this.pending.length&&!this.closed&&!this.finished)this.flushTimer=setTimeout(()=>{this.flushTimer=null;this.flush().catch(()=>{});},120);
      }
    })();
    return this.sending;
  }
  async pollRace(){
    if(this.closed||!this.room||this.finished||this.pollRaceBusy)return;
    this.pollRaceBusy=true;const room=this.room;
    try{const result=await this.request('race/state',{room});if(this.closed||this.room!==room)return;this.emit('state',result.state);if(result.state.status==='finished'){this.finished=true;this.pending=[];}}
    catch(e){if(e.status===404){this.finished=true;this.emit('notice',{message:e.message});}else this.emit('notice',{message:e.message});}
    finally{this.pollRaceBusy=false;if(!this.closed&&this.room&&!this.finished)this.raceTimer=setTimeout(()=>this.pollRace(),120);}
  }
  close(){this.closed=true;clearTimeout(this.timer);clearTimeout(this.raceTimer);clearTimeout(this.flushTimer);window.removeEventListener('pagehide',this.onPageHide);}
}
