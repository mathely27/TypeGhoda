import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
test('3/4/8 racer matches, CPU fill, independent CPUs, live typing, and exact sprint finish',{timeout:35000},async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'gallop-match-'));
  const port=33000+Math.floor(Math.random()*10000),base=`http://127.0.0.1:${port}`,child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',GAME_SOCIAL_FILE:path.join(directory,'social.json')},stdio:['ignore','pipe','pipe']});const controllers=[],allWaiters=[];
  try{
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('Server exited');})]);
    for(const asset of ['/','/app.js','/track.js','/audio.js','/assets/horse.glb','/vendor/three.module.js'])assert.equal((await fetch(base+asset)).status,200,asset);
    async function client(){
      const controller=new AbortController();controllers.push(controller);const res=await fetch(base+'/api/events',{signal:controller.signal}),events=[],waiters=[];
      (async()=>{let buffer='';try{for await(const chunk of res.body){buffer+=new TextDecoder().decode(chunk);let end;while((end=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,end);buffer=buffer.slice(end+2);const name=block.match(/^event: (.+)$/m)?.[1],raw=block.match(/^data: (.+)$/m)?.[1];if(name&&raw){const entry={name,data:JSON.parse(raw)};events.push(entry);for(const w of [...waiters])if(w.name===name&&w.predicate(entry.data)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(entry.data);}}}}}catch(e){if(e.name!=='AbortError')throw e;}})();
      function wait(name,predicate=()=>true){const e=events.find(e=>e.name===name&&predicate(e.data));if(e)return Promise.resolve(e.data);return new Promise((resolve,reject)=>{const w={name,predicate,resolve,timer:setTimeout(()=>reject(new Error('Timeout '+name)),17000)};waiters.push(w);allWaiters.push(w);});}
      const hello=await wait('hello');return{id:hello.id,wait,async post(action,data={}){const r=await fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:hello.id,...data})});assert.equal(r.status,200);}};
    }
    const a=await client(),b=await client(),c=await client();
    await a.post('join',{size:3,level:'medium',name:'Player 123 <hello> नमस्ते'});await b.post('join',{size:3,level:'medium'});await c.post('join',{size:3,level:'medium'});
    const races=await Promise.all([a.wait('race'),b.wait('race'),c.wait('race')]);assert.ok(races.every(r=>r.room===races[0].room));
    const running=await a.wait('state',s=>s.status==='racing');assert.equal(running.riders.length,3);assert.equal(running.riders.find(r=>r.id===a.id).name,'Player 123 <hello> नमस्ते');assert.equal(running.riders.filter(r=>r.bot).length,0);
    await a.post('key',{char:races[0].text[0]});await a.post('key',{char:'~'});const typed=await a.wait('state',s=>s.riders.find(r=>r.id===a.id).errors===1);assert.equal(typed.riders.find(r=>r.id===a.id).index,1);assert.equal(typed.riders.find(r=>r.id===a.id).blocked,true);
    for(const char of races[0].text.slice(0,8))await b.post('key',{char});const held=await a.wait('state',s=>s.elapsed>typed.elapsed+.5);assert.equal(held.riders.find(r=>r.id===a.id).distance,typed.riders.find(r=>r.id===a.id).distance);assert.ok(held.riders.find(r=>r.id===b.id).distance>0);
    await a.post('cancel');await b.wait('state',s=>s.riders.some(r=>r.bot));await b.post('cancel');await c.post('cancel');
    await a.post('join',{size:4,level:'easy'});await b.post('join',{size:4,level:'easy'});const filled=await a.wait('state',s=>s.size===4);assert.equal(filled.riders.length,4);assert.equal(filled.riders.filter(r=>r.bot).length,2);await a.post('cancel');await b.post('cancel');
    await a.post('profile',{name:'AliceFriend'});await b.post('profile',{name:'BobFriend'});
    const bob=await b.wait('social',s=>s.user.name==='BobFriend');
    await a.post('friends/request',{username:'BobFriend'});const request=await b.wait('social',s=>s.incoming.length===1);
    await b.post('friends/respond',{requestId:request.incoming[0].id,accept:true});await a.wait('social',s=>s.friends.some(f=>f.name==='BobFriend'));
    await a.post('party/invite',{friendId:bob.user.id,level:'hard',size:4});const invite=await b.wait('social',s=>s.invites.length===1);
    await b.post('party/respond',{inviteId:invite.invites[0].id,accept:true});await a.wait('social',s=>s.party?.members.length===2);
    await a.post('party/start');const together=await Promise.all([a.wait('race',r=>r.level==='hard'&&r.size===4),b.wait('race',r=>r.level==='hard'&&r.size===4)]);assert.equal(together[0].room,together[1].room);
    const shared=await a.wait('state',s=>s.size===4&&s.riders.some(r=>r.name==='AliceFriend'));assert.equal(shared.riders.filter(r=>r.bot).length,2);assert.ok(shared.riders.some(r=>r.name==='BobFriend'));await a.post('cancel');await b.post('cancel');
    await c.post('join',{size:8,level:'hard',solo:true});const eight=await c.wait('state',s=>s.size===8);assert.equal(eight.riders.length,8);assert.equal(eight.riders.filter(r=>r.bot).length,7);
    const finished=await c.wait('state',s=>s.size===8&&s.status==='finished');assert.equal(finished.elapsed,10);assert.equal(finished.remaining,0);assert.notEqual(finished.winner,c.id);assert.equal(finished.riders.find(r=>r.id===c.id).rank,8);assert.equal(finished.riders.find(r=>r.id===c.id).distance,0);assert.equal(finished.riders.find(r=>r.id===c.id).speed,0);assert.ok(finished.riders.filter(r=>r.bot).every(r=>r.correct>35),'every CPU must type independently');assert.ok(finished.serverNow-finished.start>=10000&&finished.serverNow-finished.start<10300);
    await c.post('join',{size:2,level:'easy',solo:true});const two=await c.wait('state',s=>s.size===2);assert.equal(two.riders.length,2);
  }finally{for(const c of controllers)c.abort();for(const w of allWaiters)clearTimeout(w.timer);if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}await rm(directory,{recursive:true,force:true});}
});
