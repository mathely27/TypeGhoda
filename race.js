import {randomUUID} from 'node:crypto';
import {LEVELS,COUNTDOWN_MS,FINISH_DISTANCE,makeRider,raceText,typeKey,advanceRider,rankRiders,riderView} from './game.js';
function random(seed){let n=0;for(const c of seed)n=(Math.imul(n,31)+c.charCodeAt(0))|0;return ()=>{n|=0;n=n+0x6D2B79F5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
// Preserve already-running timed rooms; new rooms have a finish line and no deadline.
export const raceDuration=room=>room.finishDistance?null:room.duration??10000;
export function createRace(players,level,size,now=Date.now()){
  const id=randomUUID(),start=now+COUNTDOWN_MS;
  const riders=players.map(p=>({id:p.id,name:p.name,bot:false,userId:p.userId,sessionHash:p.sessionHash}));
  const names=['Dusty','Blaze','Comet','Storm','Willow','Rocket','Ember'];
  while(riders.length<size)riders.push({id:'cpu-'+randomUUID(),name:names[riders.length%names.length],bot:true});
  return {id,level,size,start,finishDistance:FINISH_DISTANCE,text:raceText(level,random(id+'passage')),riders,inputs:{},cancelled:{}};
}
export function raceInfo(room,now=Date.now()){return {room:room.id,text:room.text,level:room.level,size:room.size,start:room.start,serverNow:now,duration:raceDuration(room),finishDistance:room.finishDistance};}
export function ownsRider(room,session,id){return room.riders.some(r=>r.id===id&&!r.bot&&r.userId===session.user.id&&r.sessionHash===session.hash);}
// Replay deterministic 25ms steps until the first finish-line crossing.
export function raceSnapshot(room,now=Date.now()){
  if(room.result)return {...room.result,serverNow:now};
  const duration=raceDuration(room),end=duration===null?Infinity:room.start+duration,until=Math.min(Math.max(now,room.start),end);
  let raceEnd=null,winner=null;
  const riders=room.riders.map(source=>{
    const r=makeRider(source.id,source.name,source.bot),rng=random(room.id+source.id),level=LEVELS[room.level];
    r.botWpm=level.minWpm===level.maxWpm?level.wpm*(.9+rng()*.2):level.minWpm+rng()*(level.maxWpm-level.minWpm);
    r.nextKeyAt=room.start+rng()*650;
    return {r,rng,events:room.inputs[source.id]||[],next:0,cancelAt:room.cancelled[source.id]};
  });
  for(let tick=room.start;tick<until;){
    // Empty human-only races can wait indefinitely without replaying hours of idle ticks.
    if(riders.every(({r,cancelAt})=>!r.bot&&r.speed===0&&(cancelAt===undefined||cancelAt>until))){
      const nextInput=Math.min(...riders.map(item=>item.events[item.next]?.at??Infinity));
      const jump=Math.min(until,room.start+Math.max(0,Math.floor((nextInput-room.start)/25)-1)*25);
      if(jump>tick){tick=jump;if(tick>=until)break;}
    }
    const next=Math.min(tick+25,until),before=riders.map(item=>item.r.distance);
    for(const item of riders){const {r,rng,events,cancelAt}=item;
      if(cancelAt!==undefined&&!r.bot&&next>=cancelAt){r.bot=true;r.name='CPU Substitute';r.nextKeyAt=Math.max(cancelAt,room.start)+rng()*350;}
      while(item.next<events.length&&events[item.next].at<=next){const e=events[item.next++];if(cancelAt===undefined||e.at<cancelAt)typeKey(r,e.char,room.text,e.at);}
      if(r.bot)while(r.nextKeyAt<=next){typeKey(r,rng()<LEVELS[room.level].accuracy?room.text[r.index%room.text.length]:'~',room.text,r.nextKeyAt);r.nextKeyAt+=60000/(r.botWpm*5)*(.75+rng()*.5);}
      advanceRider(r,(next-tick)/1000,next);
    }
    if(room.finishDistance){
      const crossings=riders.map(({r},i)=>({r,i,at:r.distance>=room.finishDistance?tick+(next-tick)*(room.finishDistance-before[i])/(r.distance-before[i]):Infinity})).filter(c=>Number.isFinite(c.at)).sort((a,b)=>a.at-b.at||a.r.id.localeCompare(b.r.id));
      if(crossings.length){raceEnd=crossings[0].at;winner=crossings[0].r.id;const fraction=(raceEnd-tick)/(next-tick);riders.forEach(({r},i)=>{r.distance=Math.min(room.finishDistance,before[i]+(r.distance-before[i])*fraction);r.speed=0;});break;}
    }
    tick=next;
  }
  const list=riders.map(i=>i.r),ranks=rankRiders(list),finished=raceEnd!==null||now>=end,elapsed=((raceEnd??until)-room.start)/1000;
  if(winner){const at=ranks.findIndex(r=>r.id===winner);ranks.unshift(...ranks.splice(at,1));}
  const podium=finished?ranks.slice(0,Math.min(3,room.size-1)).map(r=>r.id):[];
  return {room:room.id,status:finished?'finished':now<room.start?'countdown':'racing',start:room.start,serverNow:now,duration,finishDistance:room.finishDistance,elapsed,remaining:duration===null?null:Math.max(0,duration/1000-elapsed),winner:finished?ranks[0].id:null,podium,loser:finished?ranks.at(-1).id:null,size:room.size,riders:list.map(r=>({...riderView(r,elapsed),rank:ranks.indexOf(r)+1}))};
}
export function appendInputs(room,id,events,now=Date.now()){
  const list=[...(room.inputs[id]||[])],duration=raceDuration(room),end=duration===null?Infinity:room.start+duration;
  if(room.result||room.finalized)throw new Error('This race has ended.');
  if(!Array.isArray(events)||events.length>100)throw new Error('Invalid typing batch.');
  let seq=list.at(-1)?.seq||0;const fresh=[];
  for(const event of events){
    if(!Number.isSafeInteger(event.seq)||event.seq<1||typeof event.char!=='string'||[...event.char].length!==1||!Number.isFinite(event.at))throw new Error('Invalid typing input.');
    if(event.seq<=seq)continue; // A lost response can safely be retried without duplicating keystrokes.
    if(event.seq!==seq+1)throw new Error('Typing input out of order. Please retry.');
    fresh.push(event);seq=event.seq;
  }
  if(!fresh.length)return seq;
  if(now<room.start||now>=end)throw new Error('Typing input expired.');
  if(room.cancelled[id]!==undefined)throw new Error('This rider has left the race.');
  // Slow requests and clock corrections must not delete letters or break sequencing.
  // Move an out-of-window batch together, preserving its typing rhythm within server bounds.
  const latest=fresh.at(-1).at,shift=latest<now-3000||latest>now?now-latest:0;
  for(const event of fresh){
    const at=Math.max(room.start,now-3000,list.at(-1)?.at||room.start,Math.min(now,event.at+shift));
    list.push({seq:event.seq,char:event.char,at});
  }
  room.inputs[id]=list;return seq;
}
