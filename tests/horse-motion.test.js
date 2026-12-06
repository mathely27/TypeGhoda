import test from 'node:test';
import assert from 'node:assert/strict';
import {HorseMotion,WORLD_SCALE,COURSE_LENGTH} from '../public/horse-motion.js';
import {FINISH_DISTANCE} from '../public/race-rules.js';

test('uneven network snapshots produce continuous forward travel instead of packet-sized jumps',()=>{
  const motion=new HorseMotion(),arrivals=[0,110,260,370,550,680,810,960,1100,1240,1400];let next=0,previous=0,largestStep=0,stalls=0;
  for(let now=0;now<=1650;now+=10){
    if(now>=arrivals[next]){const time=arrivals[next++];motion.push({distance:time*.04,speed:40},time,now);}
    motion.update(now,.01);const step=motion.position-previous;assert.ok(step>=0);largestStep=Math.max(largestStep,step);if(now>400&&now<1300&&step<.0001)stalls++;previous=motion.position;
  }
  assert.ok(largestStep<.18,`largest frame step: ${largestStep}`);assert.ok(stalls<5);assert.ok(motion.position>13);
});
test('idle and error snapshots never generate extra travel, including after a long connection stall',()=>{
  const motion=new HorseMotion();motion.push({distance:0,speed:0},0,0);
  for(let now=0;now<1000;now+=10)motion.update(now,.01);assert.equal(motion.position,0);
  motion.push({distance:40,speed:0,blocked:true},1000,1000);
  let previous=0,largestStep=0;
  for(let now=1000;now<5000;now+=10){motion.update(now,.01);largestStep=Math.max(largestStep,motion.position-previous);previous=motion.position;assert.ok(motion.position<=40*WORLD_SCALE);}
  assert.ok(largestStep<.2);assert.equal(motion.position,40*WORLD_SCALE);assert.equal(motion.speed,0);
  motion.push({distance:5,speed:40},900,5000);motion.update(5010,.01);assert.equal(motion.position,40*WORLD_SCALE);
});
test('animation reaches the final approved distance and settles at every display frame rate',()=>{
  for(const hz of [30,60,120]){
    const motion=new HorseMotion();motion.push({distance:0,speed:0},0,0);motion.push({distance:100,speed:0},1000,1000);
    for(let frame=0;frame<hz*4;frame++)motion.update(frame*1000/hz,1/hz);
    assert.equal(motion.position,100*WORLD_SCALE);assert.equal(motion.speed,0);
  }
});
test('the race finish distance matches the visible finish line',()=>{
  assert.ok(COURSE_LENGTH>1400);assert.equal(FINISH_DISTANCE*WORLD_SCALE,COURSE_LENGTH-100);
});
