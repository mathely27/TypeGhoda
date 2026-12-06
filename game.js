import {IDLE_STOP_MS} from './public/race-rules.js';
export {FINISH_DISTANCE} from './public/race-rules.js';
export const COUNTDOWN_MS = 2000;
export const MATCH_WAIT_MS = 2500;
export const RACE_SIZES = [2, 3, 4, 8];
export const LEVELS = {
  easy: {label:'Easy',wpm:52,minWpm:40,maxWpm:65,accuracy:.95},
  medium: {label:'Medium',wpm:60,minWpm:60,maxWpm:60,accuracy:.97},
  hard: {label:'Hard',wpm:70,minWpm:70,maxWpm:70,accuracy:.985}
};
const passages={
  easy:[
    'the morning sun shines on a quiet road beside the blue lake',
    'a small fox runs past the old gate and into the green woods',
    'we pack our bags and take the train to a town near the sea',
    'fresh rain falls on the grass as birds sing from the tall trees',
    'my friend brings warm bread and a cup of tea to the garden',
    'ride over the hill and follow the path toward the bright red barn',
    'the little boat moves across the water while the wind fills its sail',
    'a cool breeze makes the leaves dance outside the open window',
    'we build a sand castle and watch the waves roll onto the shore',
    'the sky turns gold as the last light fades behind the hills',
    'keep a steady pace and let each clean word carry you forward',
    'a happy dog waits by the door with a ball ready for a game',
    'take a deep breath and enjoy the ride through the wide open field',
    'the market is full of sweet fruit and flowers in every color',
    'at night we sit by the fire and tell stories under the stars',
    'a paper plane glides over the desk and lands near a stack of books'
  ],
  medium:[
    'a silver train winds through the valley as the morning mist begins to lift',
    'the village market opens early with fresh peaches and colorful handmade baskets',
    'find a comfortable rhythm and keep your attention on the words ahead',
    'beneath the wooden bridge a gentle river carries fallen leaves toward the coast',
    'our afternoon adventure follows a narrow trail between the cliffs and the forest',
    'the library windows glow as readers settle into their favorite quiet corners',
    'a patient rider knows that smooth steady progress can win a close competition',
    'clouds gather above the mountains while sunlight still warms the valley below',
    'we sketch the harbor and watch fishing boats return with the evening tide',
    'every small improvement begins with practice and a little patience each day',
    'the bakery fills the street with the smell of cinnamon and freshly baked bread',
    'follow the lanterns along the garden path until you reach the old stone fountain',
    'a curious traveler discovers a hidden courtyard beyond the crowded city square',
    'music drifts from an open window as cyclists pass beneath the flowering trees',
    'the final stretch rewards a clear mind and a steady flow of accurate letters',
    'we share stories on the station platform while waiting for the midnight train'
  ],
  hard:[
    'beyond the ancient observatory a winding staircase reveals an extraordinary view of the coastline',
    'consistent concentration transforms unfamiliar combinations into confident and effortless movements',
    'the expedition crossed a spectacular landscape of shimmering glaciers and weathered volcanic stone',
    'an unexpected opportunity encourages the curious apprentice to investigate a mysterious invention',
    'precision becomes increasingly valuable when competitors accelerate through the challenging final stretch',
    'the orchestra rehearses a complicated arrangement beneath the magnificent ceiling of the concert hall',
    'a thoughtful explanation can illuminate connections that initially appear entirely unrelated',
    'reflections of distant constellations tremble across the surface of the remarkably still reservoir',
    'the photographer patiently captures the intricate patterns formed by sunlight and drifting shadows',
    'a resourceful explorer adapts to unfamiliar surroundings without abandoning careful preparation',
    'rhythmic keystrokes and deliberate accuracy create a dependable foundation for exceptional performance',
    'the enthusiastic archaeologist uncovers a collection of beautifully preserved ceremonial instruments',
    'throughout the competition independent decisions gradually reshape the distance between determined rivals',
    'a spectacular thunderstorm interrupts the expedition before disappearing beyond the eastern horizon',
    'imagination and experimentation often reveal possibilities that conventional approaches overlook',
    'the magnificent greenhouse shelters an astonishing variety of delicate and unusual flowering plants'
  ]
};
// A fresh shuffled passage is stored once per room, so every racer types the same text.
export function raceText(level,rng=Math.random){const pool=[...(passages[level]||passages.easy)];for(let i=pool.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}return pool.join(' ')+' ';}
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
  // Correct input unlocks an arcade pace even for beginners; silence still brakes to zero.
  const window=Math.min(2.2,Math.max(.6,(now-(rider.firstInput??now))/1000));
  const wpm=rider.recent.length/window*12;
  const silence=rider.firstInput===null?Infinity:now-rider.lastInput;
  const activity=Math.max(0,Math.min(1,(IDLE_STOP_MS-30-silence)/260));
  const target=rider.blocked||!rider.recent.length?0:Math.min(240,(38+wpm*.95)*(1+Math.min(rider.streak,40)/80))*activity;
  rider.speed+=(target-rider.speed)*Math.min(1,dt*(rider.blocked?18:10));
  if(rider.firstInput===null||silence>=IDLE_STOP_MS||rider.speed<.25&&target===0)rider.speed=0;
  // A wrong letter locks this racer in place; braking is visible in the animation.
  if(!rider.blocked)rider.distance+=rider.speed*dt;
}
export function rankRiders(riders){return [...riders].sort((a,b)=>b.distance-a.distance||b.correct-a.correct||a.errors-b.errors||a.id.localeCompare(b.id));}
export function riderView(rider,elapsed){return {id:rider.id,name:rider.name,bot:rider.bot,distance:Math.round(rider.distance*10)/10,speed:Math.round(rider.speed),index:rider.index,streak:rider.streak,bestStreak:rider.bestStreak,errors:rider.errors,correct:rider.correct,errorAt:rider.errorAt,blocked:rider.blocked,wpm:elapsed>0?Math.round(rider.correct/5/Math.max(elapsed/60,1/60)):0,accuracy:rider.correct+rider.errors?Math.round(rider.correct/(rider.correct+rider.errors)*100):100};}
