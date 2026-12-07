import test from 'node:test';
import assert from 'node:assert/strict';
import {createRace,raceSnapshot,appendInputs,raceDuration,raceInfo} from '../race.js';
import {courseLayout,WORLD_SCALE} from '../public/race-rules.js';
const player={id:'a',userId:'user-a',name:'Alice',sessionHash:'private'};
test('a short race stays open before the visible finish, then ends and freezes on that line',()=>{
  const room=createRace([player,{...player,id:'b',userId:'user-b'}],'easy',2,1000);
  room.inputs.a=Array.from({length:300},(_,i)=>({seq:i+1,char:room.text[i%room.text.length],at:room.start+i*100}));
  const result=raceSnapshot(room,room.start+60000),course=courseLayout(room.finishDistance);
  assert.equal(result.status,'finished');assert.equal(result.winner,'a');assert.ok(result.elapsed<30);
  const before=raceSnapshot(room,room.start+result.elapsed*1000-250);
  assert.equal(before.status,'racing');assert.ok(before.riders.every(r=>r.distance*WORLD_SCALE<course.finish));
  assert.equal(result.riders.find(r=>r.id===result.winner).distance*WORLD_SCALE,course.finish);
  assert.ok(result.riders.every(r=>r.distance*WORLD_SCALE<=course.finish));
  assert.deepEqual(raceSnapshot(room,room.start+120000).riders,result.riders);
});
test('delayed typing batches and clock skew preserve letters instead of permanently breaking sync',()=>{
  for(const skew of [-6000,8000]){
    const room=createRace([player,{...player,id:'b',userId:'user-b'}],'easy',2,1000),now=room.start+15000;
    const events=Array.from({length:8},(_,i)=>({seq:i+1,char:room.text[i],at:now+skew+i*100})),original=JSON.stringify(events);
    assert.equal(appendInputs(room,'a',events,now),8);assert.equal(JSON.stringify(events),original);
    assert.ok(room.inputs.a.every(e=>e.at>=now-3000&&e.at<=now));assert.equal(room.inputs.a.at(-1).at-room.inputs.a[0].at,700);
    const rider=raceSnapshot(room,now+25).riders.find(r=>r.id==='a');assert.equal(rider.correct,8);assert.equal(rider.blocked,false);assert.ok(rider.speed>0);assert.ok(rider.distance>0);
    const stored=JSON.stringify(room.inputs.a);assert.equal(appendInputs(room,'a',events,now+10000),8);assert.equal(JSON.stringify(room.inputs.a),stored);
  }
});
test('a malformed batch never partly mutates already accepted input',()=>{
  const room=createRace([player],'easy',2,1000),at=room.start+100;
  appendInputs(room,'a',[{seq:1,char:room.text[0],at}],at);const original=JSON.stringify(room.inputs);
  assert.throws(()=>appendInputs(room,'a',[{seq:2,char:room.text[1],at:at+100},{seq:4,char:room.text[2],at:at+200}],at+200),/order/);
  assert.equal(JSON.stringify(room.inputs),original);
});
test('race replay is deterministic and freezes at the first finish-line crossing',()=>{
  const room=createRace([player],'hard',8,1000),original=JSON.stringify(room);
  assert.deepEqual(raceSnapshot(room,10000),raceSnapshot(JSON.parse(original),10000));assert.equal(JSON.stringify(room),original);
  const finished=raceSnapshot(room,room.start+180000);assert.ok(finished.elapsed>5);assert.ok(finished.elapsed<60);assert.equal(finished.status,'finished');assert.notEqual(finished.winner,'a');assert.equal(finished.riders.find(r=>r.id==='a').distance,0);assert.ok(finished.riders.filter(r=>r.bot).every(r=>r.correct>30));assert.equal(finished.riders.find(r=>r.id===finished.winner).distance,room.finishDistance);assert.deepEqual(raceSnapshot(room,room.start+360000).riders,finished.riders);assert.equal(raceSnapshot(room,room.start+360000).elapsed,finished.elapsed);
});
test('typing batches are idempotent, independent, brake on errors and stop on idle',()=>{
  const room=createRace([player,{...player,id:'b',userId:'user-b'}],'easy',3,1000);
  const events=Array.from({length:12},(_,i)=>({seq:i+1,char:room.text[i],at:3100+i*90}));
  assert.equal(appendInputs(room,'a',events,4200),12);assert.equal(appendInputs(room,'a',events,4200),12);assert.equal(room.inputs.a.length,12);
  assert.throws(()=>appendInputs(room,'a',[{seq:14,char:'a',at:4200}],4200),/order/);
  const live=raceSnapshot(room,4250),a=live.riders.find(r=>r.id==='a'),b=live.riders.find(r=>r.id==='b');assert.ok(a.distance>0);assert.equal(b.distance,0);
  appendInputs(room,'a',[{seq:13,char:'~',at:4300}],4300);const braking=raceSnapshot(room,4400).riders.find(r=>r.id==='a');assert.equal(braking.blocked,true);
  assert.equal(raceSnapshot(room,5000).riders.find(r=>r.id==='a').distance,braking.distance);
  appendInputs(room,'a',[{seq:14,char:room.text[12],at:5100}],5100);const stopped=raceSnapshot(room,6200).riders.find(r=>r.id==='a');assert.equal(stopped.speed,0);assert.ok(stopped.distance>braking.distance);
});
test('cancelling one rider creates an independent CPU substitute',()=>{
  const room=createRace([player,{...player,id:'b',userId:'user-b'}],'medium',3,1000);room.cancelled.a=3500;
  const state=raceSnapshot(room,9000);assert.equal(state.riders.find(r=>r.id==='a').bot,true);assert.ok(state.riders.find(r=>r.id==='a').distance>0);assert.equal(state.riders.find(r=>r.id==='b').distance,0);
});

test('new race passages vary and remain identical for all players in the same room',()=>{
  for(const level of ['easy','medium','hard']){const rooms=Array.from({length:32},()=>createRace([player],level,2));assert.equal(new Set(rooms.map(r=>r.text)).size,32);assert.ok(new Set(rooms.map(r=>r.text.split(' ').slice(0,4).join(' '))).size>5);for(const r of rooms){assert.ok(r.text.length>900);assert.ok(r.text.endsWith(' '));assert.ok(!r.text.includes('undefined'));assert.equal(raceInfo(r).text,raceInfo(JSON.parse(JSON.stringify(r))).text);}}
});
test('human-only races have no time limit, including after a long idle wait',()=>{
  const room=createRace([player,{...player,id:'b',userId:'user-b'}],'easy',2,1000);
  assert.equal(raceDuration(room),null);assert.equal(raceInfo(room).duration,null);
  const idle=raceSnapshot(room,room.start+3600000);assert.equal(idle.status,'racing');assert.equal(idle.elapsed,3600);assert.equal(idle.winner,null);assert.equal(idle.remaining,null);assert.ok(idle.riders.every(r=>r.distance===0));
  const at=room.start+3600000;appendInputs(room,'a',[{seq:1,char:room.text[0],at}],at);
  assert.ok(raceSnapshot(room,at+200).riders.find(r=>r.id==='a').distance>0);
});
test('2, 3, 4 and 8 riders receive distinct places, a bounded podium and one last-place loser',()=>{
  for(const size of [2,3,4,8]){
    const players=Array.from({length:size},(_,i)=>({...player,id:'player-'+i,userId:'user-'+i}));
    const room=createRace(players,'easy',size,1000);room.finishDistance=120;
    for(let n=0;n<size-1;n++)room.inputs[players[n].id]=Array.from({length:30},(_,i)=>({seq:i+1,char:room.text[i],at:room.start+n*200+i*(80+n*20)}));
    const state=raceSnapshot(room,room.start+20000),ranks=state.riders.map(r=>r.rank).sort((a,b)=>a-b);
    assert.equal(state.status,'finished');assert.equal(state.winner,players[0].id);assert.deepEqual(ranks,Array.from({length:size},(_,i)=>i+1));assert.equal(state.podium.length,Math.min(3,size-1));assert.equal(state.loser,players.at(-1).id);assert.ok(!state.podium.includes(state.loser));assert.ok(state.riders.every(r=>r.distance<=room.finishDistance));
    assert.deepEqual(raceSnapshot(room,room.start+90000).riders,state.riders);
  }
});
test('crossing order is independent of rider array order',()=>{
  const room=createRace([{...player,id:'later'},player],'easy',2,1000);room.finishDistance=12;
  room.inputs.a=Array.from({length:10},(_,i)=>({seq:i+1,char:room.text[i],at:room.start+i*100}));
  room.inputs.later=room.inputs.a.map(e=>({...e,at:e.at+100}));
  const state=raceSnapshot(room,room.start+2000);assert.equal(state.winner,'a');assert.equal(state.riders.find(r=>r.id==='a').rank,1);
});
test('already-created timed rooms retain their legacy finish',()=>{
  const room=createRace([player],'easy',2,1000);delete room.finishDistance;room.duration=30000;
  assert.equal(raceSnapshot(room,room.start+29999).status,'racing');assert.equal(raceSnapshot(room,room.start+30000).elapsed,30);assert.equal(raceSnapshot(room,room.start+30000).status,'finished');
  delete room.duration;assert.equal(raceDuration(room),10000);assert.equal(raceSnapshot(room,room.start+10000).status,'finished');
});
