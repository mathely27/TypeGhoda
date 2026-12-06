import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRider,typeKey,advanceRider,riderView,raceText,LEVELS,FINISH_DISTANCE,COUNTDOWN_MS,rankRiders} from '../game.js';
test('every mistake immediately slows the horse and resets its combo',()=>{const r=makeRider('a','A');for(let i=0;i<20;i++)typeKey(r,'a','a',i*100);advanceRider(r,.2,2000);const before=r.speed;typeKey(r,'x','a',2100);assert.equal(r.speed,before*.2);assert.equal(r.streak,0);assert.equal(r.index,20);assert.equal(r.errors,1);typeKey(r,'a','a',2200);assert.equal(r.errorAt,-1);assert.equal(riderView(r,60).accuracy,95);});
test('a correct streak accelerates faster than the same rate without a combo',()=>{const a=makeRider('a','A'),b=makeRider('b','B');for(let i=0;i<30;i++){typeKey(a,'a','a',i*100);typeKey(b,'a','a',i*100);}b.streak=0;advanceRider(a,.2,3000);advanceRider(b,.2,3000);assert.ok(a.speed>b.speed);});
test('races have a finish distance and a 2-second starting countdown',()=>{assert.ok(FINISH_DISTANCE>0);assert.equal(COUNTDOWN_MS,2000);});
test('difficulty targets match the requested speeds',()=>{assert.equal(LEVELS.easy.minWpm,40);assert.equal(LEVELS.easy.maxWpm,65);assert.equal(LEVELS.medium.wpm,60);assert.equal(LEVELS.hard.wpm,70);});
function simulate(wpm){const r=makeRider(String(wpm),'Rider'),text=raceText('easy');let keyAt=0;for(let now=0;now<30000;now+=25){while(now>=keyAt){typeKey(r,text[r.index%text.length],text,now);keyAt+=60000/(wpm*5);}advanceRider(r,.025,now);}return r;}
test('a single short word gives a visible run, then brakes without more input',()=>{
  const r=makeRider('a','A');let peak=0;
  for(let now=0;now<2500;now+=25){if(now<=600&&now%200===0)typeKey(r,'a','a',now);advanceRider(r,.025,now);peak=Math.max(peak,r.speed);}
  assert.ok(peak>65);assert.ok(r.distance>50);assert.equal(r.speed,0);
  const stopped=r.distance;advanceRider(r,.025,3000);assert.equal(r.distance,stopped);
});
test('beginner pace covers ground while increasingly fast typing still earns a clear advantage',()=>{
  const beginner=simulate(15),steady=simulate(40),fast=simulate(90);
  assert.ok(beginner.distance>650);assert.ok(steady.distance>beginner.distance*1.4);assert.ok(fast.distance>steady.distance*1.3);
});
test('CPUs can beat a slow typist, and a fast typist can beat CPUs',()=>{const slow=simulate(25),cpu=simulate(70),fast=simulate(100);assert.equal(rankRiders([slow,cpu])[0],cpu);assert.equal(rankRiders([fast,cpu])[0],fast);assert.ok(cpu.distance>slow.distance);assert.ok(fast.distance>cpu.distance);});
test('the typing stream wraps endlessly without a sentence gap',()=>{const r=makeRider('a','A');for(let i=0;i<30;i++)typeKey(r,'abc '[i%4],'abc ',i*100);assert.equal(r.correct,30);assert.equal(r.errors,0);assert.equal(r.index,30);assert.ok(!raceText('easy').includes('\n'));});
test('a horse never moves before the first correct letter',()=>{const r=makeRider('a','A');for(let now=0;now<10000;now+=25)advanceRider(r,.025,now);assert.equal(r.speed,0);assert.equal(r.distance,0);});
test('server distance stops by 450ms after the last key and stays fixed until typing resumes',()=>{
  const r=makeRider('a','A');for(let now=0;now<=1000;now+=25){if(now%100===0)typeKey(r,'a','a',now);advanceRider(r,.025,now);}
  for(let now=1025;now<=1450;now+=25)advanceRider(r,.025,now);assert.equal(r.speed,0);const distance=r.distance;
  for(let now=1475;now<=3000;now+=25)advanceRider(r,.025,now);assert.equal(r.distance,distance);
  typeKey(r,'a','a',3025);advanceRider(r,.025,3025);assert.ok(r.distance>distance);
});
test('stopping typing brakes to a complete stop; typing restarts movement',()=>{const r=makeRider('a','A');for(let now=0;now<1500;now+=25){if(now%150===0)typeKey(r,'a','a',now);advanceRider(r,.025,now);}assert.ok(r.speed>30);for(let now=1500;now<3000;now+=25)advanceRider(r,.025,now);assert.equal(r.speed,0);const stopped=r.distance;for(let now=3000;now<4000;now+=25)advanceRider(r,.025,now);assert.equal(r.distance,stopped);typeKey(r,'a','a',4000);advanceRider(r,.1,4050);assert.ok(r.speed>0);assert.ok(r.distance>stopped);});
test('an error locks only that horse until a correct character is typed',()=>{const a=makeRider('a','A'),b=makeRider('b','B');for(let now=0;now<1200;now+=100){typeKey(a,'a','a',now);typeKey(b,'a','a',now);advanceRider(a,.1,now);advanceRider(b,.1,now);}typeKey(a,'x','a',1200);const stopped=a.distance,other=b.distance;typeKey(a,'\b','a',1250);for(let now=1200;now<2000;now+=100){typeKey(b,'a','a',now);advanceRider(a,.1,now);advanceRider(b,.1,now);}assert.equal(a.distance,stopped);assert.equal(a.speed,0);assert.equal(a.blocked,true);assert.ok(b.distance>other);typeKey(a,'a','a',2000);advanceRider(a,.1,2050);assert.equal(a.blocked,false);assert.ok(a.distance>stopped);});
