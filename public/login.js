import {enterGame,lastUsername,refreshProfile} from './profile.js';
const form=document.getElementById('loginForm'),submit=document.getElementById('loginSubmit'),error=document.getElementById('loginError');
let create=false;
document.getElementById('username').value=lastUsername();
refreshProfile().then(profile=>{if(profile)location.replace('/');}).catch(e=>{error.textContent=e.message;error.hidden=false;});
for(const button of document.querySelectorAll('[data-auth]'))button.addEventListener('click',()=>{create=button.dataset.auth==='register';for(const tab of document.querySelectorAll('[data-auth]')){const active=tab===button;tab.classList.toggle('selected',active);tab.setAttribute('aria-pressed',String(active));}document.getElementById('loginTitle').textContent=create?'CREATE PLAYER':'LOGIN';submit.textContent=create?'CREATE PLAYER':'LET’S PLAY';document.getElementById('password').autocomplete=create?'new-password':'current-password';error.hidden=true;});
form.addEventListener('submit',async event=>{
  event.preventDefault();error.hidden=true;
  const password=document.getElementById('password');
  if(!password.value.trim()){error.textContent='Enter your password.';error.hidden=false;password.focus();return;}
  submit.disabled=true;submit.textContent='CONNECTING…';
  for(const tab of document.querySelectorAll('[data-auth]'))tab.disabled=true;
  try{await enterGame(document.getElementById('username').value,document.getElementById('password').value,create);form.reset();location.replace('/');}
  catch(e){error.textContent=e.message;error.hidden=false;}
  finally{submit.disabled=false;submit.textContent=create?'CREATE PLAYER':'LET’S PLAY';for(const tab of document.querySelectorAll('[data-auth]'))tab.disabled=false;}
});
