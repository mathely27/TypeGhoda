// Local game profile only. Passwords are never saved or sent to the server.
const sessionKey='gallop-player';
export function getProfile(){try{const profile=JSON.parse(sessionStorage.getItem(sessionKey));return profile&&typeof profile.username==='string'?profile:null;}catch{return null;}}
export function enterGame(username){const profile={username};try{sessionStorage.setItem(sessionKey,JSON.stringify(profile));localStorage.setItem('gallop-last-name',username);}catch{}return profile;}
export function lastUsername(){try{return localStorage.getItem('gallop-last-name')||'';}catch{return '';}}
export function leaveGame(){try{sessionStorage.removeItem(sessionKey);}catch{}}
