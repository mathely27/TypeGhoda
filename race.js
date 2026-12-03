import {randomUUID} from 'node:crypto';
import {LEVELS,COUNTDOWN_MS,RACE_DURATION_MS,makeRider,raceText,typeKey,advanceRider,rankRiders,riderView} from './game.js';
function random(seed){let n=0;for(const c of seed)n=(Math.imul(n,31)+c.charCodeAt(0))|0;return ()=>{n|=0;n=n+0x6D2B79F5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
// Rooms created before the 30-second update retain their original 10-second duration.
export const raceDuration=room=>room.duration??10000;
export function createRace(players,level,size,now=Date.now()){
  const id=randomUUID(),start=now+COUNTDOWN_MS;
  const riders=players.map(p=>({id:p.id,name:p.name,bot:false,userId:p.userId,sessionHash:p.sessionHash}));
  const names=['Dusty','Blaze','Comet','Storm','Willow','Rocket','Ember'];
  while(riders.length<size)riders.push({id:'cpu-'+randomUUID(),name:names[riders.length%names.length],bot:true});
  return {id,level,size,start,duration:RACE_DURATION_MS,text:raceText(level,random(id+'passage')),riders,inputs:{},cancelled:{}};
}
export function raceInfo(room,now=Date.now()){return {room:room.id,text:room.text,level:room.level,size:room.size,start:room.start,serverNow:now,duration:raceDuration(room)};}
export function ownsRider(room,session,id){return room.riders.some(r=>r.id===id&&!r.bot&&r.userId===session.user.id&&r.sessionHash===session.hash);}
// Replay a short, deterministic 25ms simulation. No process clock, timer or in-memory room is required.
export function raceSnapshot(room,now=Date.now()){
  const duration=raceDuration(room),end=room.start+duration,until=Math.min(Math.max(now,room.start),end),elapsed=(until-room.start)/1000;
  const riders=room.riders.map(source=>{
    const r=makeRider(source.id,source.name,source.bot),rng=random(room.id+source.id),level=LEVELS[room.level];
    r.botWpm=level.minWpm===level.maxWpm?level.wpm*(.9+rng()*.2):level.minWpm+rng()*(level.maxWpm-level.minWpm);
    r.nextKeyAt=room.start+rng()*650;
    return {r,rng,events:room.inputs[source.id]||[],next:0,cancelAt:room.cancelled[source.id]};
  });
  for(let tick=room.start;tick<until;){const next=Math.min(tick+25,until);
    for(const item of riders){const {r,rng,events,cancelAt}=item;
      if(cancelAt!==undefined&&!r.bot&&next>=cancelAt){r.bot=true;r.name='CPU Substitute';r.nextKeyAt=Math.max(cancelAt,room.start)+rng()*350;}
      while(item.next<events.length&&events[item.next].at<=next){const e=events[item.next++];if(cancelAt===undefined||e.at<cancelAt)typeKey(r,e.char,room.text,e.at);}
      if(r.bot)while(r.nextKeyAt<=next){typeKey(r,rng()<LEVELS[room.level].accuracy?room.text[r.index%room.text.length]:'~',room.text,r.nextKeyAt);r.nextKeyAt+=60000/(r.botWpm*5)*(.75+rng()*.5);}
      advanceRider(r,(next-tick)/1000,next);
    }tick=next;
  }
  const list=riders.map(i=>i.r),ranks=rankRiders(list),finished=now>=end;
  return {room:room.id,status:finished?'finished':now<room.start?'countdown':'racing',start:room.start,serverNow:now,duration:raceDuration(room),elapsed,remaining:Math.max(0,duration/1000-elapsed),winner:finished?ranks[0].id:null,size:room.size,riders:list.map(r=>({...riderView(r,elapsed),rank:ranks.indexOf(r)+1}))};
}
export function appendInputs(room,id,events,now=Date.now()){
  const list=room.inputs[id]||[],end=room.start+raceDuration(room);
  if(!Array.isArray(events)||events.length>100)throw new Error('Invalid typing batch.');
  let seq=list.at(-1)?.seq||0;
  for(const event of events){
    if(!Number.isSafeInteger(event.seq)||event.seq<1||typeof event.char!=='string'||[...event.char].length!==1||!Number.isFinite(event.at))throw new Error('Invalid typing input.');
    if(event.seq<=seq)continue; // A lost response can safely be retried without duplicating keystrokes.
    if(event.seq!==seq+1)throw new Error('Typing input out of order. Please retry.');
    if(now<room.start||event.at<room.start||event.at>=end||now-event.at>3000||event.at>now+200)throw new Error('Typing input expired.');
    if(room.cancelled[id]!==undefined)throw new Error('This rider has left the race.');
    const at=Math.max(list.at(-1)?.at||room.start,Math.min(now,event.at));
    list.push({seq:event.seq,char:event.char,at});seq=event.seq;
  }
  room.inputs[id]=list;return seq;
}
