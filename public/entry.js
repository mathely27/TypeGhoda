import {refreshProfile} from './profile.js';
try{if(!await refreshProfile())location.replace('/login.html');else{document.querySelector('.game').hidden=false;await import('./app.js');}}catch{location.replace('/login.html');}
