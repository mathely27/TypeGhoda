import {getProfile} from './profile.js';
if(!getProfile())location.replace('/login.html');
else{document.querySelector('.game').hidden=false;import('./app.js');}
