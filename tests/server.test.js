import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mockSupabase} from './helpers/supabase.mjs';
test('authenticated friends races, account checks, missing friends, CPU mode and the 10-second finish',{timeout:35000},async()=>{
  const mock=await mockSupabase(),port=33000+Math.floor(Math.random()*10000),base=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,GAME_IGNORE_ENV:'1',SUPABASE_URL:mock.url,SUPABASE_SECRET_KEY:'test-key',PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});const controllers=[],allWaiters=[];
  try{
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('Server exited');})]);
    assert.equal((await fetch(base+'/api/events')).status,401);assert.equal((await fetch(base+'/api/auth/session')).status,401);
    for(const asset of ['/','/login.html','/assets/horse.glb','/vendor/three.module.js'])assert.equal((await fetch(base+asset)).status,200);
    async function client(username){
      const register=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password:'123'})});assert.equal(register.status,200);const cookie=register.headers.get('set-cookie').split(';')[0];
      const controller=new AbortController();controllers.push(controller);const res=await fetch(base+'/api/events',{headers:{cookie},signal:controller.signal}),events=[],waiters=[];
      (async()=>{let buffer='';try{for await(const chunk of res.body){buffer+=new TextDecoder().decode(chunk);let end;while((end=buffer.indexOf('\n\n'))>=0){const block=buffer.slice(0,end);buffer=buffer.slice(end+2);const name=block.match(/^event: (.+)$/m)?.[1],raw=block.match(/^data: (.+)$/m)?.[1];if(name&&raw){const entry={name,data:JSON.parse(raw)};events.push(entry);for(const w of [...waiters])if(w.name===name&&w.predicate(entry.data)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(entry.data);}}}}}catch(e){if(e.name!=='AbortError')throw e;}})();
      function wait(name,predicate=()=>true){const e=events.find(e=>e.name===name&&predicate(e.data));if(e)return Promise.resolve(e.data);return new Promise((resolve,reject)=>{const w={name,predicate,resolve,timer:setTimeout(()=>reject(new Error('Timeout '+name)),16000)};waiters.push(w);allWaiters.push(w);});}
      const hello=await wait('hello');return{id:hello.id,cookie,wait,async post(action,data={},expected=200){const r=await fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({id:hello.id,...data})});const result=await r.json();assert.equal(r.status,expected,result.error);return result;}};
    }
    const a=await client('AliceFriend'),b=await client('BobFriend');await a.post('profile',{name:'Impersonation attempt',ready:true});await b.post('profile',{ready:true});const bob=await b.wait('social',s=>s.user.name==='BobFriend');
    await a.post('friends/request',{username:'not-a-real-player'},400);assert.equal(mock.requests.size,0);assert.equal(mock.accounts.size,2);
    const denied=await fetch(base+'/api/key',{method:'POST',headers:{'Content-Type':'application/json',cookie:b.cookie},body:JSON.stringify({id:a.id,char:'a'})});assert.equal(denied.status,401);
    await a.post('join',{size:4,level:'easy',solo:false},409);
    await a.post('friends/request',{username:'BobFriend'});const request=await b.wait('social',s=>s.incoming.length===1);await b.post('friends/respond',{requestId:request.incoming[0].id,accept:true});await a.wait('social',s=>s.friends.some(f=>f.name==='BobFriend'));
    await a.post('party/invite',{friendId:bob.user.id,level:'medium',size:3});const invite=await b.wait('social',s=>s.invites.length===1);await b.post('party/respond',{inviteId:invite.invites[0].id,accept:true});await a.wait('social',s=>s.party?.members.length===2);await a.post('party/start');
    const ra=await a.wait('race'),rb=await b.wait('race');assert.equal(ra.room,rb.room);const live=await a.wait('state',s=>s.status==='racing'&&s.size===3);assert.equal(live.riders.filter(r=>r.bot).length,1);assert.ok(live.riders.some(r=>r.name==='AliceFriend'));
    await a.post('key',{char:ra.text[0]});await a.post('key',{char:'~'});const typed=await a.wait('state',s=>s.riders.find(r=>r.id===a.id).errors===1);assert.equal(typed.riders.find(r=>r.id===a.id).blocked,true);
    await a.post('cancel');await b.wait('state',s=>s.size===3&&s.riders.filter(r=>r.bot).length===2);await b.post('cancel');
    await a.post('join',{solo:true,level:'hard',size:8});const eight=await a.wait('state',s=>s.size===8);assert.equal(eight.riders.filter(r=>r.bot).length,7);const end=await a.wait('state',s=>s.size===8&&s.status==='finished');assert.equal(end.elapsed,10);assert.notEqual(end.winner,a.id);assert.equal(end.riders.find(r=>r.id===a.id).distance,0);assert.ok(end.riders.filter(r=>r.bot).every(r=>r.correct>30));
    await a.post('auth/logout');assert.equal((await fetch(base+'/api/auth/session',{headers:{cookie:a.cookie}})).status,401);
    const wrong=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'AliceFriend',password:'wrong'})});assert.equal(wrong.status,401);
    const returning=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'AliceFriend',password:'123'})});assert.equal(returning.status,200);
  }finally{for(const c of controllers)c.abort();for(const w of allWaiters)clearTimeout(w.timer);if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}await mock.close();}
});
