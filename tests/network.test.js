import test from 'node:test';
import assert from 'node:assert/strict';
import {GameConnection} from '../public/network.js';
const social={user:{name:'QA'},friends:[],incoming:[],outgoing:[],invites:[],party:null};
const response=data=>({ok:true,status:200,json:async()=>({receivedAt:Date.now(),serverNow:Date.now(),...data})});
function environment(t,fetcher){const oldFetch=globalThis.fetch,oldWindow=globalThis.window;globalThis.window=new EventTarget();globalThis.fetch=fetcher;return ()=>{globalThis.fetch=oldFetch;globalThis.window=oldWindow;};}
async function connected(t,fetcher){const restore=environment(t,fetcher);const game=new GameConnection();t.after(()=>{game.close();restore();});await new Promise(resolve=>game.addEventListener('hello',resolve,{once:true}));return game;}
test('a lost typing response retries identical sequence numbers without dropping new letters',async t=>{
  const batches=[];let fail=true;
  const game=await connected(t,async(url,options)=>{const body=JSON.parse(options.body);if(url.endsWith('/key')){batches.push(body.events);if(fail){fail=false;throw new Error('Lost response');}return response({ack:body.events.at(-1).seq});}return response({social});});
  game.room='race-1';game.key('r');game.key('i');await assert.rejects(game.flush());game.key('d');await game.flush();assert.deepEqual(batches.map(b=>b.map(e=>e.seq)),[[1,2],[1,2,3]]);assert.equal(game.pending.length,0);
});
test('a rejected typing request retains every letter and retries without a sequence gap',async t=>{
  const batches=[];let fail=true;
  const game=await connected(t,async(url,options)=>{const body=JSON.parse(options.body);if(url.endsWith('/key')){batches.push(body.events);if(fail){fail=false;return {ok:false,status:400,json:async()=>({error:'Typing input expired.'})};}return response({ack:body.events.at(-1).seq});}return response({social});});
  game.room='race';game.key('a');game.key('b');await assert.rejects(game.flush());
  assert.equal(game.pending.length,2);game.key('c');await game.flush();
  assert.deepEqual(batches.map(b=>b.map(e=>e.seq)),[[1,2],[1,2,3]]);assert.equal(game.pending.length,0);
});
test('an unconfirmed typing response cannot discard the pending input',async t=>{
  let confirm=false;
  const game=await connected(t,async(url,options)=>url.endsWith('/key')?response(confirm?{ack:JSON.parse(options.body).events.at(-1).seq}:{}):response({social}));
  game.room='race';game.key('a');await assert.rejects(game.flush());assert.equal(game.pending.length,1);confirm=true;await game.flush();assert.equal(game.pending.length,0);
});
test('a failed request from an old race cannot clear the next race input',async t=>{
  let finishOld;
  const game=await connected(t,async(url,options)=>{if(url.endsWith('/key'))return new Promise(resolve=>{finishOld=resolve;});return response({social});});
  game.pollRace=()=>{};game.room='old';game.key('a');const sending=game.flush();
  game.ingest({race:{room:'new',start:Date.now()}});game.key('b');finishOld({ok:false,status:400,json:async()=>({error:'Typing input expired.'})});await sending;
  assert.deepEqual(game.pending.map(e=>e.char),['b']);
});
test('quitting remains available while a typing request is delayed or rejected',async t=>{
  let finishTyping;
  const game=await connected(t,async url=>url.endsWith('/key')?new Promise(resolve=>{finishTyping=resolve;}):response({social}));
  game.room='race';game.key('a');const sending=game.flush();await game.post('cancel');
  assert.equal(game.room,null);assert.equal(game.pending.length,0);
  finishTyping({ok:false,status:400,json:async()=>({error:'This rider has left the race.'})});await sending;
});
test('a delayed old lobby response cannot restart the previous race',async t=>{
  const game=await connected(t,async()=>response({social}));const seen=[];game.pollRace=()=>{};game.addEventListener('race',e=>seen.push(JSON.parse(e.data).room));
  game.ingest({race:{room:'first',start:100}});game.ingest({race:{room:'second',start:200}});game.ingest({race:{room:'first',start:100}});assert.deepEqual(seen,['first','second']);assert.equal(game.room,'second');
});

test('accept/decline applies its response immediately and ignores a slower earlier sync',async t=>{
  let resolveSync;const game=await connected(t,async url=>{
    if(url.endsWith('/sync'))return new Promise(resolve=>{resolveSync=resolve;});
    if(url.endsWith('/friends/respond'))return response({social:{...social,friends:[{name:'Bob'}],incoming:[]}});
    return response({social});
  });
  const seen=[];game.addEventListener('social',e=>seen.push(JSON.parse(e.data)));
  const oldSync=game.sync();await game.post('friends/respond',{requestId:'request',accept:true});assert.equal(seen.at(-1).friends[0].name,'Bob');
  resolveSync(response({social:{...social,incoming:[{id:'request'}]}}));await oldSync;assert.equal(seen.at(-1).incoming.length,0);assert.equal(seen.at(-1).friends[0].name,'Bob');
});

test('parallel friend responses reconcile once without restoring either handled request',async t=>{
  const pending={},requests=[];const game=await connected(t,async(url,options)=>{
    const data=JSON.parse(options.body);requests.push(url);
    if(url.endsWith('/friends/respond'))return new Promise(resolve=>{pending[data.requestId]=resolve;});
    return response({social});
  });
  const seen=[];game.addEventListener('social',e=>seen.push(JSON.parse(e.data)));
  const first=game.post('friends/respond',{requestId:'one',accept:false}),second=game.post('friends/respond',{requestId:'two',accept:false});
  pending.two(response({social:{...social,incoming:[{id:'one'}]}}));await second;
  pending.one(response({social:{...social,incoming:[{id:'two'}]}}));await first;await game.polling;
  assert.equal(seen.at(-1)?.incoming.length||0,0);assert.equal(requests.filter(url=>url.endsWith('/sync')).length,1);
});

test('starting a race gives immediate feedback, shares duplicate clicks and uses the initial snapshot',async t=>{
  let finishStart,startCalls=0;
  const game=await connected(t,async url=>{if(url.endsWith('/party/start')){startCalls++;return new Promise(resolve=>{finishStart=resolve;});}return response({social});});
  game.pollRace=()=>{};const seen=[];
  for(const name of ['starting','race','state'])game.addEventListener(name,e=>seen.push({name,data:JSON.parse(e.data)}));
  const first=game.startRace('party/start'),duplicate=game.startRace('party/start');assert.equal(first,duplicate);assert.equal(startCalls,1);assert.deepEqual(seen,[{name:'starting',data:{active:true}}]);
  finishStart(response({social,race:{room:'race',start:Date.now()+2000},state:{status:'countdown',remaining:null}}));await first;
  assert.deepEqual(seen.map(e=>e.name),['starting','race','state','starting']);assert.equal(seen.at(-1).data.active,false);assert.equal(game.startingRace,null);
});

test('a failed race start clears the pending state so the host can retry',async t=>{
  let fail=true;
  const game=await connected(t,async url=>{if(url.endsWith('/party/start')&&fail){fail=false;return {ok:false,status:400,json:async()=>({error:'A friend is still loading.'})};}return response({social});});
  const activity=[];game.addEventListener('starting',e=>activity.push(JSON.parse(e.data).active));
  await assert.rejects(game.startRace('party/start'),/still loading/);assert.equal(game.startingRace,null);await game.startRace('party/start');assert.deepEqual(activity,[true,false,true,false]);
});
