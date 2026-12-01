import http from 'node:http';
import {randomUUID} from 'node:crypto';
export async function mockSupabase(){
  const accounts=new Map(),sessions=new Map(),requests=new Map(),friendships=new Set();
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost'),table=u.pathname.replace('/rest/v1/','');let raw='';for await(const part of req)raw+=part;const body=raw?JSON.parse(raw):{};
    const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(data===undefined?'':JSON.stringify(data));};
    const eq=key=>u.searchParams.get(key)?.replace(/^eq\./,'');
    if(table==='players'){
      if(req.method==='POST'){if([...accounts.values()].some(a=>a.username_key===body.username_key))return json(409,{code:'23505'});accounts.set(body.id,body);return json(201,[body]);}
      const result=[...accounts.values()].filter(a=>!eq('username_key')||a.username_key===eq('username_key'));return json(200,result.map(a=>Object.fromEntries((u.searchParams.get('select')||'id,username').split(',').map(k=>[k,a[k]]))));
    }
    if(table==='player_sessions'){
      if(req.method==='POST'){sessions.set(body.token_hash,body);return json(201);}
      if(req.method==='DELETE'){sessions.delete(eq('token_hash'));return json(204);}
      const s=sessions.get(eq('token_hash'));return json(200,s?[{...s,players:accounts.get(s.player_id)}]:[]);
    }
    if(table==='friendships')return json(200,[...friendships].map(pair=>{const [player_id,friend_id]=pair.split('|');return {player_id,friend_id};}));
    if(table==='friend_requests'){
      if(req.method==='POST'){if(!accounts.has(body.to_player)||!accounts.has(body.from_player))return json(409,{code:'23503'});if([...requests.values()].some(r=>(r.from_player===body.from_player&&r.to_player===body.to_player)||(r.to_player===body.from_player&&r.from_player===body.to_player)))return json(409,{code:'23505'});const record={id:body.id||randomUUID(),...body};requests.set(record.id,record);return json(201);}
      if(req.method==='DELETE'){const r=requests.get(eq('id'));if(r?.from_player===eq('from_player'))requests.delete(r.id);return json(204);}
      return json(200,[...requests.values()]);
    }
    if(table==='rpc/game_respond_friend_request'){
      const r=requests.get(body.p_request);if(!r||r.to_player!==body.p_player)return json(400,{code:'P0001'});
      if(body.p_accept){friendships.add(r.from_player+'|'+r.to_player);friendships.add(r.to_player+'|'+r.from_player);}requests.delete(r.id);return json(200);
    }
    return json(404,{code:'PGRST205'});
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {url:`http://127.0.0.1:${server.address().port}`,accounts,sessions,requests,friendships,close:()=>new Promise(resolve=>server.close(resolve))};
}
