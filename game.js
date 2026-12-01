export const RACE_DURATION_MS = 10000;
export const COUNTDOWN_MS = 2000;
export const MATCH_WAIT_MS = 2500;
export const RACE_SIZES = [2, 3, 4, 8];
export const LEVELS = {
  easy: {label:'Easy',wpm:52,minWpm:40,maxWpm:65,accuracy:.95},
  medium: {label:'Medium',wpm:60,minWpm:60,maxWpm:60,accuracy:.97},
  hard: {label:'Hard',wpm:70,minWpm:70,maxWpm:70,accuracy:.985}
};
const passages={
  easy:'ride into the sunrise and race across the green valley keep your hands steady and let your horse fly every perfect letter gives you power chase the flag and find your flow ',
  medium:'find your rhythm and ride beyond the mountains a steady hand wins the sprint keep your focus as the rivals thunder past the trees precision and speed bring you closer to the finish ',
  hard:'the rivals accelerate through the final stretch build a perfect combo and chase a legendary victory keep your rhythm sharp as the crowd cheers every keystroke counts in this lightning sprint '
};
export const raceText=level=>passages[level]||passages.easy;
export function makeRider(id,name,bot=false){return {id,name,bot,distance:0,speed:0,index:0,correct:0,errors:0,streak:0,bestStreak:0,recent:[],errorAt:-1,lastInput:0,firstInput:null,blocked:false,nextKeyAt:0,botWpm:0};}
export function typeKey(rider,char,text,now){
  if(char==='\b')return false;
  if(typeof char!=='string'||[...char].length!==1)return false;
  rider.lastInput=now;rider.firstInput??=now;
  if(char===text[rider.index%text.length]){
    rider.index++;if(text[rider.index%text.length]==='\n')rider.index++;
    rider.correct++;rider.streak++;rider.bestStreak=Math.max(rider.bestStreak,rider.streak);rider.recent.push(now);rider.errorAt=-1;rider.blocked=false;return true;
  }
  rider.errors++;rider.streak=0;rider.errorAt=rider.index;rider.blocked=true;rider.speed*=.2;return false;
}
export function advanceRider(rider,dt,now){
  rider.recent=rider.recent.filter(t=>now-t<2200);
  // There is no base speed. Only correct, recent input can move a horse.
  const window=Math.min(2.2,Math.max(.6,(now-(rider.firstInput??now))/1000));
  const wpm=rider.recent.length/window*12;
  const silence=rider.firstInput===null?Infinity:now-rider.lastInput;
  const activity=Math.max(0,Math.min(1,(700-silence)/450));
  const target=rider.blocked?0:Math.min(180,wpm*1.05*(1+Math.min(rider.streak,40)/80))*activity;
  rider.speed+=(target-rider.speed)*Math.min(1,dt*(rider.blocked?18:10));
  if(rider.firstInput===null||silence>=900||rider.speed<.25&&target===0)rider.speed=0;
  // A wrong letter locks this racer in place; braking is visible in the animation.
  if(!rider.blocked)rider.distance+=rider.speed*dt;
}
export function rankRiders(riders){return [...riders].sort((a,b)=>b.distance-a.distance||b.correct-a.correct||a.errors-b.errors||a.id.localeCompare(b.id));}
export function riderView(rider,elapsed){return {id:rider.id,name:rider.name,bot:rider.bot,distance:Math.round(rider.distance*10)/10,speed:Math.round(rider.speed),index:rider.index,streak:rider.streak,bestStreak:rider.bestStreak,errors:rider.errors,correct:rider.correct,errorAt:rider.errorAt,blocked:rider.blocked,wpm:elapsed>0?Math.round(rider.correct/5/Math.max(elapsed/60,1/60)):0,accuracy:rider.correct+rider.errors?Math.round(rider.correct/(rider.correct+rider.errors)*100):100};}
