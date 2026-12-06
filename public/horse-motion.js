import {WORLD_SCALE} from './race-rules.js';
export {WORLD_SCALE,COURSE_LENGTH} from './race-rules.js';

// Render between approved race snapshots instead of chasing each new position.
// A bounded playback clock also prevents a late packet from teleporting a horse.
export class HorseMotion{
  constructor(){this.samples=[];this.position=0;this.speed=0;this.time=null;this.interval=120;}
  push(rider,serverTime,receivedAt){
    const last=this.samples.at(-1);
    if(last&&serverTime<=last.time)return;
    if(last)this.interval+=(Math.min(1000,serverTime-last.time)-this.interval)*.2;
    const position=Math.max(last?.position||0,rider.distance*WORLD_SCALE);
    this.samples.push({time:serverTime,receivedAt,position,speed:rider.blocked?0:rider.speed*WORLD_SCALE});
    if(this.time===null){this.time=serverTime;this.position=position;}
    if(this.samples.length>64)this.samples.shift();
  }
  update(now,dt){
    const last=this.samples.at(-1);if(!last)return;
    const delay=Math.max(180,Math.min(500,this.interval*1.4));
    const desired=Math.min(last.time,last.time+Math.max(0,now-last.receivedAt)-delay);
    this.time=Math.max(this.time,Math.min(desired,this.time+dt*1000*1.25));
    while(this.samples.length>2&&this.samples[1].time<=this.time)this.samples.shift();
    const a=this.samples[0],b=this.samples[1];let position=a.position;
    if(b){
      const duration=(b.time-a.time)/1000,t=Math.max(0,Math.min(1,(this.time-a.time)/(b.time-a.time))),distance=b.position-a.position;
      if(distance>0){
        // Monotone Hermite interpolation: preserve momentum without overshooting a stop.
        const slope=distance/duration;let v0=Math.max(0,a.speed)/slope,v1=Math.max(0,b.speed)/slope;
        const length=Math.hypot(v0,v1);if(length>3){v0*=3/length;v1*=3/length;}
        const t2=t*t,t3=t2*t;
        position=a.position+distance*((-2*t3+3*t2)+(t3-2*t2+t)*v0+(t3-t2)*v1);
      }
    }
    position=Math.max(this.position,Math.min(last.position,position));
    this.speed=dt>0?(position-this.position)/dt:0;this.position=position;
  }
}
