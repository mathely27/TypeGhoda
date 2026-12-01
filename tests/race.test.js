import test from 'node:test';
import assert from 'node:assert/strict';
import {createRace,raceSnapshot,appendInputs} from '../race.js';
const player={id:'a',userId:'user-a',name:'Alice',sessionHash:'private'};
test('race replay is deterministic, leaves stored input untouched and has an exact 10-second finish',()=>{
  const room=createRace([player],'hard',8,1000),original=JSON.stringify(room);
  assert.deepEqual(raceSnapshot(room,10000),raceSnapshot(JSON.parse(original),10000));assert.equal(JSON.stringify(room),original);
  const finished=raceSnapshot(room,20000);assert.equal(finished.elapsed,10);assert.equal(finished.status,'finished');assert.notEqual(finished.winner,'a');assert.equal(finished.riders.find(r=>r.id==='a').distance,0);assert.ok(finished.riders.filter(r=>r.bot).every(r=>r.correct>30));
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
