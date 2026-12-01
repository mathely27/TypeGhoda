export const usernameKey=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
export class DatabaseError extends Error{constructor(message,code='',status=503){super(message);this.code=code;this.status=status;}}
export class SupabaseStore{
  constructor({url,key,fetcher=fetch}){this.url=url.replace(/\/$/,'');this.key=key;this.fetcher=fetcher;}
  async request(resource,{method='GET',body,prefer}={}){
    if(!this.url||!this.key)throw new DatabaseError('Add the Supabase URL and server key to .env first.');
    const headers={apikey:this.key,'Content-Type':'application/json'};if(this.key.startsWith('eyJ'))headers.Authorization='Bearer '+this.key;if(prefer)headers.Prefer=prefer;
    let response;try{response=await this.fetcher(this.url+'/rest/v1/'+resource,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});}catch{throw new DatabaseError('Database is temporarily unavailable. Try again.');}
    const raw=await response.text();let data=null;try{data=raw?JSON.parse(raw):null;}catch{}
    if(!response.ok){const code=data?.code||String(response.status);if(['PGRST205','PGRST202','42P01'].includes(code))throw new DatabaseError('Database update needed. Run the latest Supabase setup SQL.',code);if([401,403].includes(response.status))throw new DatabaseError('Supabase server key is invalid. Check .env.',code);if(code==='23505')throw new DatabaseError('This entry already exists.',code,409);if(code==='P0001')throw new DatabaseError('This request is no longer available.',code,409);throw new DatabaseError('Database request failed. Please try again.',code);}
    return data;
  }
  async rows(table,select){const all=[];for(let offset=0;;offset+=1000){const chunk=await this.request(table+'?select='+select+'&limit=1000&offset='+offset);all.push(...chunk);if(chunk.length<1000)return all;}}
  async findAccount(key){const rows=await this.request('players?username_key=eq.'+encodeURIComponent(key)+'&select=id,username,username_key,password_hash&limit=1');return rows[0]||null;}
  async createAccount(account){try{return (await this.request('players',{method:'POST',body:account,prefer:'return=representation'}))[0];}catch(e){if(e.code==='23505')throw new DatabaseError('Username is already taken. Log in instead.',e.code,409);throw e;}}
  async createSession(session){await this.request('player_sessions',{method:'POST',body:session});}
  async getSession(hash){const rows=await this.request('player_sessions?token_hash=eq.'+encodeURIComponent(hash)+'&select=token_hash,expires_at,players(id,username)&limit=1');const row=rows[0];return row&&row.players?{hash:row.token_hash,expiresAt:Date.parse(row.expires_at),user:{id:row.players.id,username:row.players.username}}:null;}
  async deleteSession(hash){await this.request('player_sessions?token_hash=eq.'+encodeURIComponent(hash),{method:'DELETE'});}
  async loadSocial(){const [accounts,friendships,requests]=await Promise.all([this.rows('players','id,username,username_key'),this.rows('friendships','player_id,friend_id'),this.rows('friend_requests','id,from_player,to_player')]);return {users:accounts.map(a=>({id:a.id,key:a.username_key,name:a.username,friends:friendships.filter(f=>f.player_id===a.id).map(f=>f.friend_id)})),requests:requests.map(r=>({id:r.id,from:r.from_player,to:r.to_player}))};}
  async addRequest(request){try{await this.request('friend_requests',{method:'POST',body:{id:request.id,from_player:request.from,to_player:request.to}});}catch(e){if(e.code==='23505')throw new DatabaseError('A request between you two is already pending.',e.code,409);throw e;}}
  async respondRequest(playerId,requestId,accept){await this.request('rpc/game_respond_friend_request',{method:'POST',body:{p_player:playerId,p_request:requestId,p_accept:accept}});}
  async cancelRequest(playerId,requestId){await this.request('friend_requests?id=eq.'+encodeURIComponent(requestId)+'&from_player=eq.'+encodeURIComponent(playerId),{method:'DELETE'});}
  async liveContext(playerId){return this.request('rpc/game_live_context',{method:'POST',body:{p_player:playerId}});}
  async getLive(key){const rows=await this.request('game_live_state?key=eq.'+encodeURIComponent(key)+'&select=value,version&limit=1');return rows[0]||{value:null,version:0};}
  async compareLive(key,version,value,race=null){return this.request('rpc/game_live_cas',{method:'POST',body:{p_key:key,p_version:version,p_value:value,p_race:race}});}

}
