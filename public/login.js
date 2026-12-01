import {getProfile,enterGame,lastUsername} from './profile.js';
if(getProfile())location.replace('/');
const form=document.getElementById('loginForm');
document.getElementById('username').value=lastUsername();
form.addEventListener('submit',event=>{
  event.preventDefault();
  enterGame(document.getElementById('username').value);
  // This is a simple game entry screen, without password verification.
  form.reset();
  location.replace('/');
});
