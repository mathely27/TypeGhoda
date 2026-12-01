import {config} from './config.js';
import {SupabaseStore} from './database.js';
import {AuthService} from './auth.js';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {SocialHub} from './social.js';
import {LEVELS,RACE_DURATION_MS,COUNTDOWN_MS,RACE_SIZES,makeRider,raceText,typeKey,advanceRider,riderView,rankRiders} from './game.js';
const root=path.resolve(fileURLToPath(new URL('./public/',import.meta.url)));
const clients=new Map(),rooms=new Map();
const botNames=['Dusty','Blaze','Comet','Storm','Willow','Rocket','Ember'];
const send=(client,event,data)=>{if(client?.res&&!client.res.destroyed)client.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);};
const store=new SupabaseStore({url:config.supabaseUrl,key:config.supabaseKey});
const auth=new AuthService({store,cookieName:config.cookieName,secureCookie:config.secureCookie,onRevoke(hash){for(const c of clients.values())if(c.sessionHash===hash){send(c,'signedout',{});c.res.end();}}});
const social=new SocialHub({store,clients,send,startRace:createRace,prepareClient:leave,isRacing:c=>['countdown','racing'].includes(rooms.get(c.room)?.status),file:process.env.GAME_SOCIAL_FILE||fileURLToPath(new URL('./data/social.json',import.meta.url))});
try{await social.load();}catch(e){console.log('Supabase setup pending: '+e.message);}
function configureBot(rider,level,now){const c=LEVELS[level];rider.botWpm=c.minWpm===c.maxWpm?c.wpm*(.9+Math.random()*.2):c.minWpm+Math.random()*(c.maxWpm-c.minWpm);rider.nextKeyAt=now+Math.random()*650;}
function leave(client){if(client.room){const room=rooms.get(client.room);if(room&&room.status!=='finished'){const r=room.riders.find(r=>r.id===client.id);if(r){r.bot=true;r.name='CPU Substitute';configureBot(r,room.level,Date.now());}}client.room=null;}}
function createRace(players,level,size){
  const now=Date.now(),start=now+COUNTDOWN_MS;
  const room={id:randomUUID(),level,size,text:raceText(level),riders:players.map(p=>makeRider(p.id,p.name)),start,last:start,status:'countdown',winner:null};
  while(room.riders.length<size){const n=room.riders.length,r=makeRider('cpu-'+randomUUID(),botNames[n%botNames.length],true);configureBot(r,level,start);room.riders.push(r);}
  rooms.set(room.id,room);
  for(const p of players){p.room=room.id;send(p,'race',{room:room.id,text:room.text,level,size,start,serverNow:now,duration:RACE_DURATION_MS});}
  social.broadcast();
}
function snapshot(room,now){const elapsed=Math.max(0,(Math.min(now,room.start+RACE_DURATION_MS)-room.start)/1000);const ranks=rankRiders(room.riders);return {status:room.status,start:room.start,serverNow:now,duration:RACE_DURATION_MS,elapsed,remaining:Math.max(0,RACE_DURATION_MS/1000-elapsed),winner:room.winner,size:room.size,riders:room.riders.map(r=>({...riderView(r,elapsed),rank:ranks.indexOf(r)+1}))};}
setInterval(()=>{
  const now=Date.now();
  for(const [id,room] of rooms){
    if(room.status==='countdown'&&now>=room.start)room.status='racing';
    if(room.status==='racing'){
      const simNow=Math.min(now,room.start+RACE_DURATION_MS),dt=Math.max(0,(simNow-room.last)/1000);room.last=simNow;
      for(const r of room.riders){
        if(r.bot){let budget=0;while(simNow>=r.nextKeyAt&&budget++<20){typeKey(r,Math.random()<LEVELS[room.level].accuracy?room.text[r.index%room.text.length]:'~',room.text,r.nextKeyAt);r.nextKeyAt+=(60000/(r.botWpm*5))*(.75+Math.random()*.5);}}
        advanceRider(r,dt,simNow);
      }
      if(now>=room.start+RACE_DURATION_MS){room.status='finished';room.winner=rankRiders(room.riders)[0].id;room.finishedAt=now;social.broadcast();}
    }
    if(!room.lastBroadcast||now-room.lastBroadcast>=95){const data=snapshot(room,now);for(const r of room.riders){const c=clients.get(r.id);if(c?.room===id)send(c,'state',data);}room.lastBroadcast=now;}
    if((room.finishedAt&&now-room.finishedAt>60000)||!room.riders.some(r=>clients.get(r.id)?.room===id))rooms.delete(id);
  }
},25).unref();
setInterval(()=>{for(const c of clients.values())c.res.write(': keepalive\n\n');social.expire();},5000).unref();
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.glb':'model/gltf-binary','.woff2':'font/woff2','.json':'application/json','.txt':'text/plain'};
const json=(res,status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  try{
    if(url.pathname==='/api/auth/session'&&req.method==='GET'){const session=await auth.read(req);return json(res,session?200:401,session?{user:session.user}:{error:'Please log in.'});}
    if(url.pathname==='/api/events'&&req.method==='GET'){
      const session=await auth.read(req);if(!session)return json(res,401,{error:'Please log in.'});
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive','X-Accel-Buffering':'no'});
      const client={id:randomUUID(),userId:session.user.id,name:session.user.username,sessionHash:session.hash,res,room:null,gameReady:false};clients.set(client.id,client);send(client,'hello',{id:client.id});
      req.on('close',()=>{leave(client);clients.delete(client.id);social.disconnect(client);});return;
    }
    if(url.pathname.startsWith('/api/')&&req.method==='POST'){
      if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return json(res,403,{error:'Invalid request origin.'});
      let body='';for await(const chunk of req){body+=chunk;if(body.length>8192)return json(res,413,{error:'Request is too large.'});}
      const data=JSON.parse(body||'{}');
      if(['/api/auth/login','/api/auth/register'].includes(url.pathname)){const result=await auth.enter(req,data,url.pathname.endsWith('/register'));return json(res,200,{user:result.user},{'Set-Cookie':result.cookie});}
      if(url.pathname==='/api/auth/logout'){await auth.revoke(req);return json(res,200,{ok:true},{'Set-Cookie':auth.cookie('',true)});}
      const session=await auth.read(req);if(!session)return json(res,401,{error:'Please log in.'});
      const client=clients.get(data.id);if(!client||client.userId!==session.user.id||client.sessionHash!==session.hash)return json(res,401,{error:'Reconnect to the game.'});
      if(url.pathname==='/api/profile'){const result=await social.register(client,session.user.username,data.ready);return json(res,200,{ok:true,...result});}
      if(/^\/api\/(friends|party)\//.test(url.pathname)){const result=await social.handle(client,url.pathname.slice(5),data);return json(res,200,{ok:true,...result});}
      if(url.pathname==='/api/join'){
        if(client.party)return json(res,409,{error:'Leave your party to play against the computer.'});
        // Friends races start only through accepted invitations, never random matching.
        if(data.solo!==true)return json(res,409,{error:'Open Friends and invite a friend to race.'});
        leave(client);const level=Object.hasOwn(LEVELS,data.level)?data.level:'easy',size=RACE_SIZES.includes(data.size)?data.size:4;client.name=session.user.username;createRace([client],level,size);
      }else if(url.pathname==='/api/cancel'){leave(client);social.broadcast();}
      else if(url.pathname==='/api/key'){const room=rooms.get(client.room),r=room?.riders.find(r=>r.id===client.id),now=Date.now();if(room?.status==='racing'&&now<room.start+RACE_DURATION_MS&&r&&!r.bot)typeKey(r,data.char,room.text,now);}
      else return json(res,404,{error:'Not found.'});
      return json(res,200,{ok:true});
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
    const filename=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!filename.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
    const file=await readFile(filename);res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream','Cache-Control':filename.includes('/vendor/')?'public, max-age=86400':'no-cache'});res.end(req.method==='HEAD'?undefined:file);
  }catch(e){return json(res,e.status||(e.code==='ENOENT'?404:400),{error:e.code==='ENOENT'?'Not found.':e instanceof SyntaxError?'Invalid request.':e.message||'Invalid request.'});}
});

server.listen(Number(process.env.PORT)||3000,process.env.HOST||'0.0.0.0',()=>console.log(`Gallop Type is running at http://localhost:${server.address().port}`));
