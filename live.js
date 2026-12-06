import {SocialHub} from './social.js';
import {LEVELS,RACE_SIZES} from './game.js';
import {createRace,raceInfo,raceSnapshot,raceDuration,ownsRider,appendInputs} from './race.js';
const fail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e;};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const racing=(client,now)=>Boolean(client.room&&(client.roomEnd===null||client.roomEnd>now));
// Every operation reconstructs its state from Supabase. No worker affinity is required.
export class LiveGame{
  constructor(store){this.store=store;}
  async hub(context,session,now,username){
    const value=context.lobby.value||{},clients=new Map((value.clients||[]).map(c=>[c.id,{...c}]));
    const closed=Object.fromEntries(Object.entries(value.closed||{}).filter(([,at])=>at>now-60000));
    const racePreviews=Object.fromEntries(Object.entries(value.racePreviews||{}).filter(([,entry])=>entry.expiresAt>now));
    let created=null;
    const scopedStore={loadSocial:async()=>{
      if(username&&!context.users.some(u=>u.key===username.normalize('NFKC').trim().toLowerCase())){
        const target=await this.store.findAccount(username.normalize('NFKC').trim().toLowerCase());
        if(target)context.users.push({id:target.id,key:target.username_key,name:target.username,friends:[]});
      }
      return {users:context.users,requests:context.requests};
    }};
    // Apply the confirmed mutation to this scoped snapshot instead of fetching the same data again.
    scopedStore.addRequest=async request=>{await this.store.addRequest(request);context.requests.push(request);};
    scopedStore.respondRequest=async(playerId,requestId,accept)=>{
      const request=context.requests.find(r=>r.id===requestId&&r.to===playerId);
      await this.store.respondRequest(playerId,requestId,accept);
      if(accept&&request)for(const [id,friend] of [[request.from,request.to],[request.to,request.from]]){const user=context.users.find(u=>u.id===id);if(user&&!user.friends.includes(friend))user.friends.push(friend);}
      context.requests=context.requests.filter(r=>r.id!==requestId);
    };
    scopedStore.cancelRequest=async(playerId,requestId)=>{await this.store.cancelRequest(playerId,requestId);context.requests=context.requests.filter(r=>!(r.id===requestId&&r.from===playerId));};
    const hub=new SocialHub({clients,store:scopedStore,send:()=>{},isRacing:c=>racing(c,now),prepareClient:c=>{c.room=null;c.roomEnd=0;},startRace:(players,level,size)=>{
      created=createRace(players,level,size,Date.now());
      // This expiry only bounds the discovery cache; the race itself has no deadline.
      racePreviews[created.id]={info:raceInfo(created),expiresAt:created.start+300000};
      for(const c of players){c.room=created.id;c.roomEnd=null;}
    }});
    hub.parties=new Map((value.parties||[]).map(p=>[p.id,p]));hub.invites=new Map((value.invites||[]).map(i=>[i.id,i]));
    let pruned=false;
    for(const c of clients.values())if(c.lastSeen<now-45000){clients.delete(c.id);hub.disconnect(c);pruned=true;}
    hub.expire();await hub.load();
    return {hub,clients,closed,racePreviews,pruned,get race(){return created;},value:()=>({closed,racePreviews,clients:[...clients.values()],parties:[...hub.parties.values()],invites:[...hub.invites.values()]})};
  }
  async lobby(session,data,action='sync'){
    if(!validId(data.id))fail('Reload the game to connect.',400);
    // Quitting a race writes only this authenticated rider's cancellation into its own race row.
    if(['cancel','disconnect'].includes(action)&&data.room)await this.cancelRace(session,data);
    const friendAction=action.startsWith('friends/');
    for(let attempt=0;attempt<12;attempt++){
      const context=await this.store.liveContext(session.user.id),now=Date.now(),state=await this.hub(context,session,now,action==='friends/request'?data.username:null),{hub,clients}=state;
      if(state.closed[data.id]&&action!=='disconnect')fail('This game tab has closed. Refresh to reconnect.',409);
      let client=clients.get(data.id);
      if(client&&(client.userId!==session.user.id||client.sessionHash!==session.hash))fail('This game connection belongs to another login.',401);
      if(!client){client={id:data.id,userId:session.user.id,sessionHash:session.hash,name:session.user.username,room:null,roomEnd:0,gameReady:data.ready===true,lastSeen:now};clients.set(client.id,client);}
      let result={},write=state.pruned||!context.lobby.value||!context.lobby.value.clients?.some(c=>c.id===data.id)||now-client.lastSeen>8000;
      if(action==='disconnect'){state.closed[client.id]=now;clients.delete(client.id);hub.disconnect(client);write=true;}
      else{
        if(write||action!=='sync')client.lastSeen=now;
        if(['connect','profile'].includes(action)||(action==='sync'&&data.ready===true&&!client.gameReady)){client.gameReady=client.gameReady||data.ready===true;write=true;}
        else if(friendAction){result=await hub.handle(client,action,data);}
        else if(action.startsWith('party/')){result=await hub.handle(client,action,data);write=true;}
        else if(action==='join'){
          if(client.party)fail('Leave your party to play against the computer.',409);
          if(data.solo!==true)fail('Open Friends and invite a friend to race.',409);
          if(racing(client,now))fail('Finish or quit your current race first.',409);
          const level=Object.hasOwn(LEVELS,data.level)?data.level:'easy',size=RACE_SIZES.includes(data.size)?data.size:4;
          hub.startRace([client],level,size);write=true;
        }else if(action==='cancel'){if(client.room&&data.room&&client.room!==data.room)fail('This race has already changed.',409);client.room=null;client.roomEnd=0;write=true;}
        else if(action!=='sync')fail('Not found.',404);
      }
      // Friend records have their own atomic DB operations; do not repeat side effects on a lobby conflict.
      if(friendAction)return {ok:true,...result,social:hub.view(client)};
      if(write&&!await this.store.compareLive('lobby',context.lobby.version,state.value(),state.race))continue;
      const response={ok:true,...result,id:client.id,serverNow:now,social:action==='disconnect'?null:hub.view(client)};
      if(client.room&&action!=='disconnect'){
        const preview=state.racePreviews[client.room]?.info;
        if(preview)response.race={...preview,serverNow:Date.now()};
        else{const room=(await this.store.getLive('race:'+client.room)).value;if(room&&ownsRider(room,session,client.id))response.race=raceInfo(room);}
        // The host can render the confirmed countdown without another race/state round trip.
        if(state.race)response.state=raceSnapshot(state.race,Date.now());
      }
      return response;
    }
    fail('The game is busy. Please try again.',409);
  }
  async room(session,data){
    if(!validId(data.id)||!validId(data.room))fail('Invalid race.',400);
    const row=await this.store.getLive('race:'+data.room);
    if(!row.value)fail('This race has ended. Return to the paddock.',404);
    if(!ownsRider(row.value,session,data.id))fail('This rider belongs to another login.',403);
    return row;
  }
  async keys(session,data){
    for(let attempt=0;attempt<12;attempt++){
      const row=await this.room(session,data),room=row.value,now=Date.now();
      if(room.result||room.finalized)return {ok:true,ack:room.inputs[data.id]?.at(-1)?.seq||0,ended:true};
      const earliestFinish=room.finishDistance?room.start+room.finishDistance/240*1000:room.start+raceDuration(room);
      if(raceDuration(room)!==null&&now>=earliestFinish)return {ok:true,ack:room.inputs[data.id]?.at(-1)?.seq||0,ended:true};
      // Include this batch before deciding the winner; it may contain valid delayed input.
      const ack=appendInputs(room,data.id,data.events,now);
      const snapshot=now>=earliestFinish?raceSnapshot(room,now):null,ended=snapshot?.status==='finished';
      if(ended){room.result=snapshot;room.finalized=true;}
      if(await this.store.compareLive('race:'+room.id,row.version,room)){if(ended)await this.releaseRace(room.id);return {ok:true,ack,ended};}
    }fail('Typing sync is busy. Retrying…',409);
  }
  async state(session,data){
    for(let attempt=0;attempt<12;attempt++){
      const row=await this.room(session,data),room=row.value,now=Date.now();
      const snapshot=raceSnapshot(room,now);
      if(snapshot.status==='finished'){
        if(!room.result){room.result=snapshot;room.finalized=true;if(!await this.store.compareLive('race:'+room.id,row.version,room))continue;}
        await this.releaseRace(room.id);
      }
      return {ok:true,state:snapshot};
    }fail('Race sync is busy. Try again.',409);
  }
  async cancelRace(session,data){
    for(let attempt=0;attempt<12;attempt++){
      const row=await this.room(session,data),room=row.value;
      if(room.finalized||room.cancelled[data.id]!==undefined)return;
      room.cancelled[data.id]=Date.now();
      if(await this.store.compareLive('race:'+room.id,row.version,room))return;
    }fail('Please try leaving the race again.',409);
  }
  async releaseRace(roomId){
    for(let attempt=0;attempt<12;attempt++){
      const row=await this.store.getLive('lobby'),value=row.value;if(!value)return;
      const clients=value.clients||[];if(!clients.some(c=>c.room===roomId))return;
      for(const client of clients)if(client.room===roomId){client.room=null;client.roomEnd=0;}
      if(value.racePreviews?.[roomId])value.racePreviews[roomId].expiresAt=Date.now()+60000;
      if(await this.store.compareLive('lobby',row.version,value))return;
    }fail('Saving the race result. Retrying…',409);
  }
}
