import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {LEVELS,RACE_SIZES} from './game.js';
const keyOf=name=>String(name||'Rider').normalize('NFKC').trim().toLowerCase()||'rider';
const fail=message=>{throw new Error(message);};
export class SocialHub{
  constructor({clients,send,startRace,isRacing,prepareClient,file,store}){Object.assign(this,{clients,send,startRace,isRacing,prepareClient,file,store});this.users=[];this.requests=[];this.parties=new Map();this.invites=new Map();this.saveQueue=Promise.resolve();}
  async load(){if(this.store){const data=await this.store.loadSocial();this.users=data.users;this.requests=data.requests;return;}try{const data=JSON.parse(await readFile(this.file,'utf8'));this.users=data.users||[];this.requests=data.requests||[];}catch(e){if(e.code!=='ENOENT')throw e;}}
  save(){if(this.store)return Promise.resolve();const data=JSON.stringify({users:this.users,requests:this.requests});const write=this.saveQueue.catch(()=>{}).then(async()=>{await mkdir(path.dirname(this.file),{recursive:true});await writeFile(this.file+'.tmp',data,{mode:0o600});await rename(this.file+'.tmp',this.file);});this.saveQueue=write;return write;}
  user(id){return this.users.find(u=>u.id===id);}
  ensure(name){const key=keyOf(name);let user=this.users.find(u=>u.key===key);if(!user){user={id:randomUUID(),key,name:String(name||'Rider'),friends:[]};this.users.push(user);}return user;}
  online(userId){return [...this.clients.values()].filter(c=>c.userId===userId);}
  status(userId){const sessions=this.online(userId);return sessions.some(c=>this.isRacing(c))?'Racing':sessions.some(c=>c.party&&this.parties.has(c.party))?'In party':sessions.length?'Online':'Offline';}
  view(client){const user=this.user(client.userId);if(!user)return null;const party=this.parties.get(client.party);return {user:{id:user.id,name:user.name},friends:user.friends.map(id=>{const u=this.user(id);return u&&{id:u.id,name:u.name,status:this.status(id),online:this.online(id).length>0};}).filter(Boolean).sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name)),incoming:this.requests.filter(r=>r.to===user.id).map(r=>({id:r.id,name:this.user(r.from)?.name||'Rider'})),outgoing:this.requests.filter(r=>r.from===user.id).map(r=>({id:r.id,name:this.user(r.to)?.name||'Rider'})),invites:[...this.invites.values()].filter(i=>i.to===user.id&&i.expiresAt>Date.now()).map(i=>({...i,fromName:this.user(i.from)?.name||'Rider',level:this.parties.get(i.partyId)?.level,size:this.parties.get(i.partyId)?.size})),party:party?{id:party.id,ownerClientId:party.owner,level:party.level,size:party.size,members:party.members.map(id=>{const c=this.clients.get(id);return c&&{clientId:id,userId:c.userId,name:c.name,ready:c.gameReady!==false};}).filter(Boolean),invited:[...this.invites.values()].filter(i=>i.partyId===party.id).map(i=>({id:i.id,name:this.user(i.to)?.name||'Rider'}))}:null};}
  broadcast(){for(const c of this.clients.values()){const data=this.view(c);if(data)this.send(c,'social',data);}}
  notice(client,message){this.send(client,'notice',{message});}
  async register(client,name,ready=true){if(this.store)await this.load();const user=this.store?this.users.find(u=>u.key===keyOf(name)):this.ensure(name);if(!user)fail('Log in to your account first.');client.userId=user.id;client.name=user.name;client.gameReady=client.gameReady===true||ready!==false;await this.save();this.broadcast();return {user:{id:user.id,name:user.name}};}
  settings(data){return {level:Object.hasOwn(LEVELS,data.level)?data.level:'easy',size:RACE_SIZES.includes(data.size)?data.size:4};}
  leaveParty(client){const party=this.parties.get(client.party);client.party=null;if(!party)return;party.members=party.members.filter(id=>id!==client.id);if(!party.members.length){this.parties.delete(party.id);this.cancelInvites(party.id);}else if(party.owner===client.id){party.owner=party.members[0];this.cancelInvites(party.id);}}
  cancelInvites(partyId){for(const [id,i] of this.invites)if(i.partyId===partyId)this.invites.delete(id);}
  disconnect(client){this.leaveParty(client);this.broadcast();}
  expire(){let changed=false;for(const [id,i] of this.invites)if(i.expiresAt<=Date.now()||!this.parties.has(i.partyId)){this.invites.delete(id);changed=true;}if(changed)this.broadcast();}
  async handle(client,action,data){
    if(this.store)await this.load();
    const me=this.user(client.userId);if(!me)fail('Open the game with your player name first.');
    if(action==='friends/request'){
      const target=typeof data.username==='string'&&data.username.trim()?this.users.find(u=>u.key===keyOf(data.username)):null;if(!target)fail('Invalid username. No player found.');if(target.id===me.id)fail('That is your own player name.');
      if(me.friends.includes(target.id))fail('You are already friends.');
      if(this.requests.some(r=>r.from===me.id&&r.to===target.id))fail('Friend request already sent.');
      if(this.requests.some(r=>r.from===target.id&&r.to===me.id))fail('This player sent you a request. Accept it below.');
      const request={id:randomUUID(),from:me.id,to:target.id};if(this.store){await this.store.addRequest(request);await this.load();}else{this.requests.push(request);await this.save();}this.broadcast();return {message:'Friend request sent.'};
    }
    if(action==='friends/respond'){
      const request=this.requests.find(r=>r.id===data.requestId&&r.to===me.id);if(!request)fail('This request is no longer available.');
      if(this.store){await this.store.respondRequest(me.id,request.id,data.accept===true);await this.load();this.broadcast();return {message:data.accept?'Friend added.':'Request declined.'};}
      if(data.accept===true){const other=this.user(request.from);if(!me.friends.includes(other.id))me.friends.push(other.id);if(!other.friends.includes(me.id))other.friends.push(me.id);}
      this.requests=this.requests.filter(r=>r.id!==request.id);await this.save();this.broadcast();return {message:data.accept?'Friend added.':'Request declined.'};
    }
    if(action==='friends/cancel'){
      if(this.store){await this.store.cancelRequest(me.id,data.requestId);await this.load();this.broadcast();return {};}
      this.requests=this.requests.filter(r=>!(r.id===data.requestId&&r.from===me.id));await this.save();this.broadcast();return {};
    }
    if(action==='party/invite'){
      if(this.isRacing(client))fail('Finish your race before inviting a friend.');
      if(!me.friends.includes(data.friendId))fail('Add this player as a friend first.');
      const sessions=this.online(data.friendId);if(!sessions.length)fail('Your friend is offline.');
      if(!sessions.some(c=>!this.isRacing(c)&&!c.party))fail('Your friend is busy. Try after their race.');
      let party=this.parties.get(client.party);
      if(party&&party.owner!==client.id)fail('Only the party host can invite players.');
      if(!party){this.prepareClient?.(client);party={id:randomUUID(),owner:client.id,members:[client.id],...this.settings(data)};this.parties.set(party.id,party);client.party=party.id;}
      if(party.members.length>=party.size)fail('Party is full. Choose more racers first.');
      if(party.members.some(id=>this.clients.get(id)?.userId===data.friendId))fail('Your friend is already in this party.');
      if([...this.invites.values()].some(i=>i.partyId===party.id&&i.to===data.friendId))fail('Invite already sent.');
      const invite={id:randomUUID(),partyId:party.id,from:me.id,to:data.friendId,expiresAt:Date.now()+60000};this.invites.set(invite.id,invite);this.broadcast();return {message:'Race invite sent.'};
    }
    if(action==='party/respond'){
      const invite=this.invites.get(data.inviteId);if(!invite||invite.to!==me.id||invite.expiresAt<=Date.now())fail('This invite has expired.');
      if(data.accept!==true){this.invites.delete(invite.id);this.broadcast();return {message:'Invite declined.'};}
      const party=this.parties.get(invite.partyId);if(!party)fail('This party has closed.');
      if(this.isRacing(client))fail('Finish your current race first.');
      if(party.members.length>=party.size)fail('This party is full.');
      if(party.members.some(id=>this.clients.get(id)?.userId===me.id))fail('You are already in this party.');
      this.leaveParty(client);this.prepareClient?.(client);party.members.push(client.id);client.party=party.id;
      for(const [id,i] of this.invites)if(i.to===me.id)this.invites.delete(id);
      this.broadcast();return {message:'Joined your friend’s party.'};
    }
    if(action==='party/settings'){
      const party=this.parties.get(client.party);if(!party||party.owner!==client.id)fail('Only the host can change the race.');
      const next=this.settings(data);if(next.size<party.members.length)fail('Choose enough racers for everyone in the party.');Object.assign(party,next);this.broadcast();return {};
    }
    if(action==='party/leave'){this.leaveParty(client);this.broadcast();return {};}
    if(action==='party/start'){
      const party=this.parties.get(client.party);if(!party||party.owner!==client.id)fail('Only the party host can start.');
      if(party.members.length<2)fail('Wait for a friend to accept your invite.');
      const players=party.members.map(id=>this.clients.get(id)).filter(Boolean);if(players.some(c=>this.isRacing(c)))fail('A friend is already racing.');if(players.some(c=>c.gameReady===false))fail('A friend is still loading the game.');
      this.cancelInvites(party.id);this.parties.delete(party.id);for(const c of players)c.party=null;
      this.broadcast();this.startRace(players,party.level,party.size);return {};
    }
    fail('Unknown action.');
  }
}
