import {GameConnection} from './network.js';
import {mountFriends} from './friends.js';
import {getProfile,leaveGame,refreshProfile} from './profile.js';
import {setTrackState,setPreviewSize,noteTrackInput,trackReady} from './track.js';
import {audio} from './audio.js';
import {VISUAL_IDLE_MS} from './race-rules.js';
const $=id=>document.getElementById(id),game=document.querySelector('.game');
const profile=getProfile();
$('playerUsername').textContent=profile?.username||'Rider';
$('profileBtn').title=profile?.username||'Switch player';
let id,status='idle',mode='friends',level='easy',size=4,state,text='',index=0,errors=0,modelLoaded=false,connected=false,localWrong=false,lastCount=-1,windowStart=0,ribbonX=0,ribbonTarget=0,lastKeyAt=0,typingStarted=0;
let party=null,starting=false,modelError=false;
const friends=mountFriends({post,toast,getSettings:()=>({level,size}),getClientId:()=>id,onOpenChange:active=>events.setSocialActive(active),isStarting:()=>starting,isBusy:()=>starting||['countdown','racing','joining','waiting'].includes(status),onPartyChange(next){const joined=next&&(!party||party.id!==next.id);party=next;if(party){level=party.level;size=party.size;setPreviewSize(size);document.querySelectorAll('[data-level]').forEach(b=>b.classList.toggle('selected',b.dataset.level===level));document.querySelectorAll('[data-size]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.size)===size));if(joined&&['idle','waiting','finished'].includes(status))reset();}lock(starting||['waiting','joining','countdown','racing'].includes(status));readyButton();}});
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>$('toast').hidden=true,2800);}
function unlock(){try{audio.unlock();}catch{toast('AUDIO UNAVAILABLE ON THIS DEVICE.');}}
async function post(action,data={}){return events.post(action,data);}
function readyButton(){const host=party?.ownerClientId===id;const loading=Boolean(party?.members.some(m=>m.ready===false));const waiting=Boolean(party&&(!host||party.members.length<2||loading));$('startBtn').disabled=starting||['joining','countdown','racing'].includes(status)||!modelLoaded||!connected||waiting;$('startBtn').textContent=starting?'STARTING…':modelError?'3D UNAVAILABLE':!modelLoaded?'LOADING 3D...':!connected?'CONNECTING...':waiting?(loading?'LOADING RIDERS':host?'WAITING FOR FRIEND':'WAITING FOR HOST'):party?'RACE TOGETHER':mode==='friends'?'INVITE FRIENDS':'START RACE';if(status==='idle')$('raceStatus').textContent=modelError?'3D DID NOT LOAD':modelLoaded?'Ready':'Loading horses';}
function lock(active){game.classList.toggle('playing',active);$('leaveBtn').hidden=!active;const guest=party&&party.ownerClientId!==id;document.querySelectorAll('[data-mode],[data-level],[data-size]').forEach(b=>b.disabled=active||Boolean(guest)||Boolean(party&&b.dataset.mode));}
function buildRibbon(){const frag=document.createDocumentFragment();for(let i=windowStart;i<windowStart+260;i++){const span=document.createElement('span');span.textContent=text[i%text.length];span.dataset.at=i;frag.append(span);}$('textRibbon').replaceChildren(frag);}
function draw(){if(!text||status!=='racing')return;if(!$('textRibbon').children.length||index-windowStart>100){windowStart=Math.max(0,index-25);buildRibbon();}
  for(const el of $('textRibbon').children){const at=Number(el.dataset.at);el.className=at<index?'typed':at===index?(localWrong?'current wrong':'current'):'';}
  $('typeInput').setAttribute('aria-description','Next text: '+Array.from({length:45},(_,n)=>text[(index+n)%text.length]).join(''));const current=$('textRibbon').querySelector('.current');if(current){ribbonTarget=$('textWindow').clientWidth*.2-current.offsetLeft;}
}
function animateRibbon(now){if(status==='racing'){const drift=Math.min(Math.max(0,now-lastKeyAt)/1000*8,Math.max(0,$('textWindow').clientWidth*.2-28));ribbonX+=(ribbonTarget-drift-ribbonX)*.15;$('textRibbon').style.transform=`translate3d(${ribbonX}px,0,0)`;}requestAnimationFrame(animateRibbon);}
requestAnimationFrame(animateRibbon);
function reset(){status='idle';state=null;text='';index=0;errors=0;windowStart=0;localWrong=false;lastCount=-1;lock(false);setTrackState(null,id);$('stageMessage').hidden=true;$('stageMessage').replaceChildren();$('typingPanel').hidden=true;$('countdown').hidden=true;$('typeInput').disabled=true;$('typeInput').value='';$('wpm').textContent='0';$('timeLeft').textContent='0:00';$('timeLeft').classList.remove('danger');$('feedback').textContent='';$('idleText').hidden=true;$('idleText').textContent='';$('textRibbon').replaceChildren();$('textRibbon').style.transform='';$('controls').hidden=false;game.classList.remove('boosting');readyButton();}
reset();
trackReady.then(()=>{modelLoaded=true;readyButton();if(connected)post('profile',{name:profile?.username||'Rider',ready:true}).catch(e=>{friends.failed(e.message);toast(e.message);});}).catch(()=>{modelError=true;readyButton();$('raceStatus').textContent='3D DID NOT LOAD';$('feedback').textContent='HORSE AND RIDER DID NOT LOAD. PLEASE RELOAD.';toast('THE HORSE AND RIDER COULD NOT LOAD. PLEASE RELOAD.');});
const events=new GameConnection();
events.addEventListener('starting',e=>{starting=JSON.parse(e.data).active;$('profileBtn').disabled=starting;$('leaveBtn').disabled=starting;$('partyLeaveBtn').disabled=starting;lock(starting||['joining','countdown','racing'].includes(status));readyButton();friends.refresh();});
events.addEventListener('hello',e=>{const hello=JSON.parse(e.data);id=hello.id;connected=true;$('connectionText').textContent='SERVER ONLINE';if(hello.reconnected){readyButton();if(status==='racing')$('typeInput').disabled=false;}else reset();post('profile',{ready:modelLoaded}).catch(e=>{friends.failed(e.message);toast(e.message);});});
events.addEventListener('social',e=>friends.update(JSON.parse(e.data)));
events.addEventListener('notice',e=>toast(JSON.parse(e.data).message));
events.addEventListener('signedout',()=>{events.close();location.replace('/login.html');});
events.onerror=e=>{friends.failed(e?.message||'Connection lost. Reconnect to the game server.');connected=false;$('connectionText').textContent='RECONNECTING...';$('startBtn').disabled=true;$('typeInput').disabled=true;refreshProfile().then(p=>{if(!p){events.close();location.replace('/login.html');}}).catch(()=>{});};
events.addEventListener('race',e=>{const r=JSON.parse(e.data);friends.close();if($('result').open)$('result').close();reset();level=r.level;size=r.size;text=r.text;status='countdown';lock(true);$('stageMessage').hidden=true;$('countdown').hidden=false;$('countdown').textContent='2';$('raceStatus').textContent='ON YOUR MARKS';$('feedback').textContent='Type the highlighted letter.';lastCount=-1;});
events.addEventListener('state',e=>{
  if(!['countdown','racing','finished'].includes(status))return;
  state=JSON.parse(e.data);setTrackState(state,id);const me=state.riders.find(r=>r.id===id);if(!me)return;
  if(state.status==='countdown'){const count=Math.max(1,Math.ceil((state.start-state.serverNow)/1000));$('countdown').textContent=count;if(count!==lastCount){audio.effect('count');lastCount=count;}}
  if(state.status==='racing'&&status!=='racing'){status='racing';$('countdown').hidden=true;$('idleText').hidden=true;$('typingPanel').hidden=false;$('typeInput').disabled=false;$('typeInput').focus({preventScroll:true});$('raceStatus').textContent='Racing';lastKeyAt=typingStarted=performance.now();ribbonX=$('textWindow').clientWidth;draw();audio.effect('go');}
  $('wpm').textContent=me.wpm;$('timeLeft').textContent=formatTime(state.elapsed);
  game.classList.toggle('boosting',me.streak>=15&&me.speed>10&&!me.blocked&&status==='racing');
  if(status==='racing'){
    if(me.index>index){index=me.index;draw();}
    if(me.errors>errors){$('typingPanel').classList.remove('mistake');void $('typingPanel').offsetWidth;$('typingPanel').classList.add('mistake');}
    $('raceStatus').textContent=me.blocked?'BRAKED — FIX LETTER':me.speed>1?'Racing':'TYPE TO START';
    $('feedback').textContent=localWrong?'Fix the highlighted letter.':'Keep typing.';if(me.speed>1&&!me.blocked&&performance.now()-lastKeyAt<VISUAL_IDLE_MS)audio.hoof(me.speed);
  }
  errors=me.errors;
  if(state.status==='finished'&&status!=='finished')finish(me);
});
function formatTime(seconds){return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');}
function ordinal(n){return n+(n===1?'ST':n===2?'ND':n===3?'RD':'TH');}
function finish(me){
  status='finished';lock(false);$('controls').hidden=true;$('typeInput').disabled=true;$('raceStatus').textContent='FINISH!';$('feedback').textContent='';game.classList.remove('boosting');
  const won=state.winner===id,last=state.loser===id;
  $('resultContent').innerHTML=`<h2>${won?'YOU WIN!':last?'YOU LOST':ordinal(me.rank)+' PLACE'}</h2><div class="score"><div><b>${formatTime(state.elapsed)}</b><span>TIME</span></div><div><b>${me.wpm}</b><span>SPEED · WPM</span></div></div><div class="result-board" id="resultBoard"></div>`;
  for(const r of [...state.riders].sort((a,b)=>a.rank-b.rank)){
    const row=document.createElement('div');row.className='result-row'+(r.id===id?' you':'')+(state.podium.includes(r.id)?' podium':'');
    const name=document.createElement('span'),score=document.createElement('b');name.textContent=ordinal(r.rank)+' · '+(r.id===id?'YOU':r.name+(r.bot?' · CPU':''));score.textContent=r.id===state.loser?'LOST':r.wpm+' WPM';row.append(name,score);$('resultBoard').append(row);
  }
  $('result').showModal();audio.effect(state.podium.includes(id)?'win':'lose');
}
async function start(){
  if(starting||['joining','countdown','racing'].includes(status))return;
  unlock();if(!party&&mode==='friends'){friends.show();return;}
  const withParty=Boolean(party);friends.error('');
  if(!withParty)reset();status='joining';lock(true);
  try{await events.startRace(withParty?'party/start':'join',{level,size,solo:!withParty});}
  catch(e){if(status==='joining'){if(withParty){status='idle';lock(false);readyButton();}else reset();}friends.refresh();friends.error(e.message);toast(e.message);}
}
$('startBtn').addEventListener('click',start);
async function quit(){try{await post('cancel');reset();}catch(e){toast(e.message);}}
$('leaveBtn').addEventListener('click',quit);
$('againBtn').addEventListener('click',()=>{$('result').close();start();});
$('lobbyBtn').addEventListener('click',()=>{$('result').close();reset();});
$('result').addEventListener('close',()=>{if(status==='finished')reset();});
function key(char){if(status!=='racing')return;lastKeyAt=performance.now();if(char==='\b'){draw();}else if(char===text[index%text.length]){noteTrackInput(true);index++;localWrong=false;draw();audio.effect(char===' '?'word':'key',index);if(index%15===0)audio.effect('combo');}else{noteTrackInput(false);localWrong=true;draw();audio.effect('wrong');}events.key(char);}
$('typeInput').addEventListener('beforeinput',e=>{if(e.isComposing)return;if(e.inputType==='insertText'&&e.data){e.preventDefault();for(const c of e.data)key(c);}else if(e.inputType.startsWith('insert'))e.preventDefault();});
$('typeInput').addEventListener('input',e=>{if(e.target.value&&status==='racing'){for(const c of e.target.value)key(c);}e.target.value='';});
$('typeInput').addEventListener('keydown',e=>{if(e.key==='Backspace'){e.preventDefault();key('\b');}});
$('typeInput').addEventListener('paste',e=>{e.preventDefault();toast('No pasting.');});$('typeInput').addEventListener('drop',e=>e.preventDefault());
$('typingPanel').addEventListener('click',()=>{if(status==='racing')$('typeInput').focus({preventScroll:true});});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('result').open&&!$('friendsDialog').open&&['waiting','racing','countdown'].includes(status))quit();});
for(const kind of ['mode','level','size'])document.querySelectorAll(`[data-${kind}]`).forEach(button=>button.addEventListener('click',()=>{unlock();audio.effect('ui');if(kind==='mode'){mode=button.dataset.mode;readyButton();}else if(kind==='level')level=button.dataset.level;else{size=Number(button.dataset.size);setPreviewSize(size);reset();}document.querySelectorAll(`[data-${kind}]`).forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button));});friends.settings();}));
document.querySelectorAll('[data-mode],[data-level],[data-size]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('selected'))));
$('musicBtn').addEventListener('click',()=>{unlock();const on=!audio.music;audio.music=on;audio.sfx=on;$('musicBtn').classList.toggle('muted',!on);$('musicBtn').setAttribute('aria-pressed',String(on));$('musicBtn').setAttribute('aria-label',on?'Mute sound':'Enable sound');audio.effect('ui');});
$('profileBtn').addEventListener('click',async()=>{if(['waiting','countdown','racing'].includes(status))await quit();try{await post('disconnect',{room:events.room});events.close();await leaveGame();location.replace('/login.html');}catch(e){toast(e.message);}});
window.addEventListener('resize',()=>{if(status==='racing')draw();});

function adaptKeyboard(){game.classList.toggle('keyboard-open',innerWidth<700&&(window.visualViewport?.height||innerHeight)<500);}
window.visualViewport?.addEventListener('resize',adaptKeyboard);adaptKeyboard();
