import test from 'node:test';
import assert from 'node:assert/strict';
import {createRace,raceSnapshot,appendInputs,raceDuration,raceInfo} from '../race.js';
const player={id:'a',userId:'user-a',name:'Alice',sessionHash:'private'};
test('race replay is deterministic, leaves stored input untouched and has an exact 30-second finish',()=>{
  const room=createRace([player],'hard',8,1000),original=JSON.stringify(room);
  assert.deepEqual(raceSnapshot(room,10000),raceSnapshot(JSON.parse(original),10000));assert.equal(JSON.stringify(room),original);
  const finished=raceSnapshot(room,40000);assert.equal(finished.elapsed,30);assert.equal(finished.status,'finished');assert.notEqual(finished.winner,'a');assert.equal(finished.riders.find(r=>r.id==='a').distance,0);assert.ok(finished.riders.filter(r=>r.bot).every(r=>r.correct>30));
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
test('30-second races stay live after 10 seconds, finish at 30, and legacy rooms keep their old duration',()=>{
  const room=createRace([player],'easy',2,1000);assert.equal(raceSnapshot(room,room.start+10001).status,'racing');assert.equal(raceSnapshot(room,room.start+29999).status,'racing');assert.equal(raceSnapshot(room,room.start+30000).remaining,0);assert.equal(raceSnapshot(room,room.start+30000).elapsed,30);assert.equal(raceSnapshot(room,room.start+30000).status,'finished');
  const legacy={...room};delete legacy.duration;assert.equal(raceDuration(legacy),10000);assert.equal(raceSnapshot(legacy,legacy.start+10000).status,'finished');
});
