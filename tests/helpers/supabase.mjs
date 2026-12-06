import http from 'node:http';
import {randomUUID} from 'node:crypto';
export async function mockSupabase(){
  const accounts=new Map(),sessions=new Map(),requests=new Map(),friendships=new Set(),live=new Map(),calls=[];
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost'),table=u.pathname.replace('/rest/v1/','');calls.push({table,method:req.method});let raw='';for await(const part of req)raw+=part;const body=raw?JSON.parse(raw):{};
    const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(data===undefined?'':JSON.stringify(data));};
    const eq=key=>u.searchParams.get(key)?.replace(/^eq\./,'');
    if(table==='game_live_state'){
      const row=live.get(eq('key'));return json(200,row?[row]:[]);
    }
    if(table==='rpc/game_live_cas'){
      const row=live.get(body.p_key);if((row?.version||0)!==body.p_version)return json(200,false);
      live.set(body.p_key,{value:body.p_value,version:(row?.version||0)+1});
      if(body.p_race)live.set('race:'+body.p_race.id,{value:body.p_race,version:1});return json(200,true);
    }
    if(table==='rpc/game_live_context'){
      const ownRequests=[...requests.values()].filter(r=>r.from_player===body.p_player||r.to_player===body.p_player),ids=new Set([body.p_player]);
      for(const pair of friendships){const [from,to]=pair.split('|');if(from===body.p_player)ids.add(to);}
      for(const r of ownRequests){ids.add(r.from_player);ids.add(r.to_player);}
      const users=[...accounts.values()].filter(a=>ids.has(a.id)).map(a=>({id:a.id,key:a.username_key,name:a.username,friends:[...friendships].filter(f=>f.startsWith(a.id+'|')).map(f=>f.split('|')[1])}));
      return json(200,{lobby:live.get('lobby')||{value:null,version:0},users,requests:ownRequests.map(r=>({id:r.id,from:r.from_player,to:r.to_player}))});
    }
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
  return {url:`http://127.0.0.1:${server.address().port}`,accounts,sessions,requests,friendships,live,calls,close:()=>new Promise(resolve=>server.close(resolve))};
}
