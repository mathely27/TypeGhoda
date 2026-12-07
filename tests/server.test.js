import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {mockSupabase} from './helpers/supabase.mjs';
test('independent Vercel-style workers share authenticated friends, parties, typing and races',{timeout:40000},async()=>{
  const mock=await mockSupabase(),children=[],bases=[];
  try{
    for(let i=0;i<2;i++){
      const port=33000+Math.floor(Math.random()*10000),child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,GAME_IGNORE_ENV:'1',SUPABASE_URL:mock.url,SUPABASE_SECRET_KEY:'test-key',PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});children.push(child);
      await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('Server exited');})]);bases.push('http://127.0.0.1:'+port);
    }
    assert.equal((await fetch(bases[0]+'/api/auth/session')).status,401);
    assert.equal((await fetch(bases[0]+'/.env')).status,404);
    for(const asset of ['/','/login.html','/network.js','/assets/horse.glb','/assets/rider.glb','/assets/saddle.glb','/racer-model.js','/vendor/three.module.js'])assert.equal((await fetch(bases[0]+asset)).status,200);
    let worker=0;
    async function post(action,data={},cookie='',expected=200){const response=await fetch(bases[worker++%2]+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(data)});const result=await response.json();assert.equal(response.status,expected,result.error);return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};}
    async function client(username){const {cookie}=await post('auth/register',{username,password:'123'});const id=randomUUID();return {id,cookie,async post(action,data={},expected=200){return (await post(action,{id,...data},cookie,expected)).result;}};}
    for(const password of ['', '   ', undefined]){
      const rejected=await post('auth/register',{username:'EmptyPassword',password},'',400);
      assert.equal(rejected.result.error,'Enter your password.');assert.equal(rejected.cookie,undefined);
    }
    assert.equal(mock.accounts.size,0);assert.equal(mock.sessions.size,0);
    const a=await client('AliceFriend'),b=await client('BobFriend');await a.post('connect',{ready:false});await a.post('profile',{ready:true});await b.post('connect',{ready:true});
    const sessionCount=mock.sessions.size;
    const rejectedLogin=await post('auth/login',{username:'AliceFriend',password:''},'',400);
    assert.equal(rejectedLogin.result.error,'Enter your password.');assert.equal(rejectedLogin.cookie,undefined);assert.equal(mock.sessions.size,sessionCount);
    // Every call alternates between processes. The old SSE/client Map implementation fails this test.
    const alice=await a.post('profile',{name:'Impersonation',ready:false});assert.equal(alice.social.user.name,'AliceFriend');
    await a.post('friends/request',{username:'not-a-real-player'},400);assert.equal(mock.accounts.size,2);assert.equal(mock.requests.size,0);
    await post('profile',{id:a.id},b.cookie,401);
    await a.post('join',{solo:false},409);
    await a.post('friends/request',{username:'BobFriend'});const incoming=(await b.post('sync')).social.incoming;assert.equal(incoming.length,1);
    const accepted=await b.post('friends/respond',{requestId:incoming[0].id,accept:true});assert.equal(accepted.social.incoming.length,0);assert.equal(accepted.social.friends[0].name,'AliceFriend');const bob=(await a.post('sync')).social.friends[0];assert.equal(bob.name,'BobFriend');
    await a.post('party/invite',{friendId:bob.id,level:'medium',size:3});const invite=(await b.post('sync')).social.invites[0];await b.post('party/respond',{inviteId:invite.id,accept:true});
    await b.post('party/start',{},400);assert.ok((await a.post('sync')).social.party.members.every(m=>m.ready));const started=await a.post('party/start'),race=started.race;assert.equal(started.state.status,'countdown');assert.equal(started.state.remaining,null);const roomReads=mock.calls.filter(c=>c.table==='game_live_state').length;const shared=(await b.post('sync')).race;assert.equal(mock.calls.filter(c=>c.table==='game_live_state').length,roomReads,'Guest discovers the race without an extra race-row read');assert.equal(shared.room,race.room);assert.equal(race.duration,null);assert.ok(race.finishDistance>0);assert.equal(shared.text,race.text);
    const room=mock.live.get('race:'+race.room).value;room.start=Date.now()-800; // Advance shared test clock without a real countdown delay.
    const at=Date.now()-200;
    const batch=[{seq:1,char:race.text[0],at},{seq:2,char:'~',at:at+80}];
    await a.post('key',{room:race.room,events:batch});await a.post('key',{room:race.room,events:batch});
    const state=(await b.post('race/state',{room:race.room})).state,me=state.riders.find(r=>r.id===a.id);assert.equal(me.correct,1);assert.equal(me.errors,1);assert.equal(me.blocked,true);assert.equal(state.riders.filter(r=>r.bot).length,1);
    await post('key',{id:a.id,room:race.room,events:[]},b.cookie,403);
    const both=await Promise.all([a.post('key',{room:race.room,events:[{seq:3,char:race.text[1],at:Date.now()}]}),b.post('key',{room:race.room,events:[{seq:1,char:race.text[0],at:Date.now()}]})]);assert.equal(both.length,2);assert.equal(mock.live.get('race:'+race.room).value.inputs[a.id].length,3);assert.equal(mock.live.get('race:'+race.room).value.inputs[b.id].length,1);
    await a.post('cancel',{room:race.room});assert.equal((await b.post('race/state',{room:race.room})).state.riders.find(r=>r.id===a.id).bot,true);await b.post('cancel',{room:race.room});
    const cpu=(await a.post('join',{solo:true,level:'hard',size:8})).race;mock.live.get('race:'+cpu.room).value.start=Date.now()-180000;
    const end=(await a.post('race/state',{room:cpu.room})).state;assert.equal(end.status,'finished');assert.ok(end.elapsed>5);assert.ok(end.elapsed<60);assert.equal(end.podium.length,3);assert.ok(end.riders.every(r=>r.distance<=cpu.finishDistance));assert.equal(mock.live.get('lobby').value.clients.find(c=>c.id===a.id).room,null);assert.notEqual(end.winner,a.id);assert.equal(end.riders.filter(r=>r.bot).length,7);assert.equal(end.riders.find(r=>r.id===a.id).distance,0);
    // A new handler/process can recover this race without an SSE registration in its memory.
    const {LiveGame}=await import('../live.js'),{SupabaseStore}=await import('../database.js'),{AuthService}=await import('../auth.js');const store=new SupabaseStore({url:mock.url,key:'test-key'}),auth=new AuthService({store}),session=await auth.read({headers:{cookie:a.cookie}});const fresh=await new LiveGame(store).state(session,{id:a.id,room:cpu.room});assert.deepEqual(fresh.state.riders,end.riders);assert.equal(fresh.state.elapsed,end.elapsed);
    const ended=await a.post('key',{room:cpu.room,events:[{seq:1,char:cpu.text[0],at:Date.now()}]});assert.equal(ended.ended,true);assert.equal(mock.live.get('race:'+cpu.room).value.inputs[a.id],undefined);
    assert.equal((await b.post('sync')).social.friends[0].status,'Online');
    const rematch=(await a.post('join',{solo:true,level:'easy',size:2})).race;assert.notEqual(rematch.room,cpu.room);await a.post('cancel',{room:rematch.room});
    await a.post('disconnect',{room:cpu.room});await a.post('sync',{},409);assert.equal((await b.post('sync')).social.friends[0].online,false);
    await a.post('auth/logout');await a.post('sync',{},401);await post('auth/login',{username:'AliceFriend',password:'wrong'},'',401);await post('auth/login',{username:'AliceFriend',password:'123'});
  }finally{for(const child of children)if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}await mock.close();}
});
