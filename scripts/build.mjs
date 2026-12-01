import {cp,mkdir} from 'node:fs/promises';
// Only public assets are copied. Server keys and environment files never enter the browser build.
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
