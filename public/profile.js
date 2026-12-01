// The server verifies the HttpOnly session cookie. Only a display name is cached here.
let currentProfile=null;
export function getProfile(){return currentProfile;}
export function lastUsername(){try{return localStorage.getItem('gallop-last-name')||'';}catch{return '';}}
export async function refreshProfile(){const response=await fetch('/api/auth/session',{cache:'no-store'});if(response.status===401){currentProfile=null;return null;}const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not connect.');currentProfile=data.user;return currentProfile;}
export async function enterGame(username,password,create=false){const response=await fetch('/api/auth/'+(create?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not log in.');currentProfile=data.user;try{localStorage.setItem('gallop-last-name',data.user.username);sessionStorage.removeItem('gallop-player');}catch{}return currentProfile;}
export async function leaveGame(){const response=await fetch('/api/auth/logout',{method:'POST'});if(!response.ok)throw new Error('Could not log out. Try again.');currentProfile=null;}
