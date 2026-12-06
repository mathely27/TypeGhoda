import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {LiveGame} from '../live.js';
import {COUNTDOWN_MS} from '../game.js';

test('party countdown is scheduled after loading the lobby rather than before a slow database read',async()=>{
  const a={id:randomUUID(),userId:randomUUID(),sessionHash:'host-session',name:'Host',gameReady:true,lastSeen:Date.now()},b={id:randomUUID(),userId:randomUUID(),sessionHash:'friend-session',name:'Friend',gameReady:true,lastSeen:Date.now()},party={id:randomUUID(),owner:a.id,members:[a.id,b.id],level:'easy',size:3};a.party=b.party=party.id;
  let contextLoaded=0,written;
  const store={async liveContext(){await new Promise(resolve=>setTimeout(resolve,80));contextLoaded=Date.now();return {lobby:{version:1,value:{clients:[a,b],parties:[party],invites:[]}},users:[a,b].map(c=>({id:c.userId,name:c.name,key:c.name.toLowerCase(),friends:[]})),requests:[]};},async compareLive(key,version,value,race){written={key,value,race};return true;},async getLive(){assert.fail('A newly started race must not need another database read.');}};
  const result=await new LiveGame(store).lobby({user:{id:a.userId,username:a.name},hash:a.sessionHash},{id:a.id},'party/start');
  assert.ok(result.race.start>=contextLoaded+COUNTDOWN_MS);assert.equal(result.state.status,'countdown');assert.equal(result.state.remaining,null);assert.equal(result.race.duration,null);assert.ok(result.race.finishDistance>0);assert.equal(written.race.id,result.race.room);assert.equal(written.value.racePreviews[result.race.room].info.text,result.race.text);
  assert.equal(JSON.stringify(result).includes('host-session'),false);assert.equal(JSON.stringify(result).includes('friend-session'),false);
});
