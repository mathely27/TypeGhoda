const $=id=>document.getElementById(id);
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function button(text,action,className='social-action'){const b=el('button',className,text);b.type='button';b.addEventListener('click',action);return b;}
export function mountFriends({post,toast,onPartyChange,getSettings,getClientId,isBusy}){
  let snapshot=null,connectionError='',seenInvites=new Set(),seenRequests=new Set();
  const connectionTimer=setTimeout(()=>{if(!snapshot){connectionError='Game server did not respond. Please reconnect.';render();}},15000);
  const dialog=$('friendsDialog');
  async function run(action,data={}){if(action==='friends/request')$('friendError').hidden=true;try{const result=await post(action,data);if(result.message)toast(result.message);return true;}catch(e){if(action==='friends/request'){$('friendError').textContent=e.message;$('friendError').hidden=false;}else toast(e.message);return false;}}
  function show(){if(!dialog.open)dialog.showModal();}
  $('friendsBtn').addEventListener('click',show);$('closeFriends').addEventListener('click',()=>dialog.close());
  $('addFriendForm').addEventListener('submit',async e=>{e.preventDefault();const username=$('friendUsername').value;if(!username.trim()){$('friendError').textContent='Enter your friend’s username.';$('friendError').hidden=false;return;}if(await run('friends/request',{username}))$('friendUsername').value='';});
  $('partyLeaveBtn').addEventListener('click',()=>run('party/leave'));
  function section(title,items,render,empty){const group=el('section','social-section');group.append(el('h3','',title));if(!items.length){if(empty)group.append(el('p','social-empty',empty));}else for(const item of items)group.append(render(item));return group;}
  function row(name,subtitle){const root=el('div','friend-row'),info=el('div','friend-info');info.append(el('strong','',name));if(subtitle)info.append(el('span','',subtitle));root.append(info);return root;}
  function render(){
    const data=snapshot,body=$('friendsContent');body.replaceChildren();$('addFriendBtn').disabled=!data;if(!data){body.append(el('p','social-empty',connectionError||'Connecting…'));if(connectionError)body.append(button('RETRY',()=>location.reload(),'social-action primary'));return;}
    const count=data.incoming.length+data.invites.length;$('friendsBadge').textContent=count;$('friendsBadge').hidden=!count;
    $('friendsCount').textContent=data.friends.filter(f=>f.online).length+' online';
    if(data.party){const p=data.party,host=p.ownerClientId===getClientId(),group=el('section','party-card');group.append(el('h3','',host?'Your party':'Friend’s party'));group.append(el('p','party-settings',p.level.toUpperCase()+' · '+p.members.length+'/'+p.size+' RACERS'));
      for(const m of p.members){const r=row(m.name,m.ready===false?'Loading game':m.clientId===p.ownerClientId?'Host':'Ready');group.append(r);}
      for(const invite of p.invited)group.append(el('p','social-pending','Invited '+invite.name+'…'));
      const actions=el('div','social-actions');if(host){const start=button('START RACE',()=>document.getElementById('startBtn').click(),'social-action primary');start.disabled=p.members.length<2||p.members.some(m=>m.ready===false);actions.append(start);}else actions.append(el('span','social-pending','Waiting for the host to start.'));
      actions.append(button('Leave',()=>run('party/leave'),'social-action quiet'));group.append(actions);body.append(group);
    }
    if(data.invites.length)body.append(section('Race invites',data.invites,i=>{const r=row(i.fromName,'Invited you · '+i.level+' · '+i.size+' racers'),actions=el('div','social-actions');const accept=button('Join',()=>run('party/respond',{inviteId:i.id,accept:true}),'social-action primary');accept.disabled=isBusy();actions.append(accept,button('Decline',()=>run('party/respond',{inviteId:i.id,accept:false}),'social-action quiet'));r.append(actions);return r;}));
    if(data.incoming.length)body.append(section('Friend requests',data.incoming,r=>{const node=row(r.name,'Wants to be your friend'),actions=el('div','social-actions');actions.append(button('Accept',()=>run('friends/respond',{requestId:r.id,accept:true}),'social-action primary'),button('Decline',()=>run('friends/respond',{requestId:r.id,accept:false}),'social-action quiet'));node.append(actions);return node;}));
    body.append(section('Your friends',data.friends,f=>{const r=row(f.name,f.status);r.classList.toggle('online',f.online);const invite=button('Invite',()=>run('party/invite',{friendId:f.id,...getSettings()}));invite.disabled=!f.online||f.status!=='Online'||isBusy()||Boolean(data.party&&data.party.ownerClientId!==getClientId());invite.title=!f.online?'Your friend is offline':f.status!=='Online'?'Your friend is busy':'Invite to your race';r.append(invite);return r;},'Add a friend by their game username.'));
    if(data.outgoing.length){const details=el('details','sent-requests');details.append(el('summary','',`Sent requests (${data.outgoing.length})`));for(const r of data.outgoing){const node=row(r.name,'Pending');node.append(button('Cancel',()=>run('friends/cancel',{requestId:r.id}),'social-action quiet'));details.append(node);}body.append(details);}
    const party=data.party;$('partyBar').hidden=!party;if(party){$('partySummary').textContent=party.members.map(m=>m.clientId===getClientId()?'You':m.name).join(' + ');$('partyInfo').textContent=party.members.length+'/'+party.size+(party.ownerClientId===getClientId()?' · Host':' · Waiting for host');}
  }
  render();
  return {failed(message){if(!snapshot){clearTimeout(connectionTimer);connectionError=message;render();}},update(data){clearTimeout(connectionTimer);connectionError='';snapshot=data;onPartyChange(data.party);render();const freshInvites=data.invites.filter(i=>!seenInvites.has(i.id)),freshRequests=data.incoming.filter(r=>!seenRequests.has(r.id));if(freshInvites.length){toast(freshInvites[0].fromName+' invited you to race.');if(!isBusy()&&!document.querySelector('dialog[open]'))show();}else if(freshRequests.length)toast(freshRequests[0].name+' sent a friend request.');seenInvites=new Set(data.invites.map(i=>i.id));seenRequests=new Set(data.incoming.map(r=>r.id));},refresh:render,show,close(){dialog.close();},async settings(){if(snapshot?.party?.ownerClientId===getClientId()&&!await run('party/settings',getSettings())){onPartyChange(snapshot.party);render();}}};
}
