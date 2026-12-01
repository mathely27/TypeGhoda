import {randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {usernameKey} from './database.js';
const scrypt=promisify(scryptCallback);
const params={N:32768,r:8,p:1,maxmem:64*1024*1024};
export class AuthError extends Error{constructor(message,status=401){super(message);this.status=status;}}
export async function hashPassword(password){const salt=randomBytes(16).toString('hex'),hash=await scrypt(password,salt,64,params);return 'scrypt$'+salt+'$'+hash.toString('hex');}
export async function verifyPassword(password,stored){const [type,salt,encoded]=String(stored).split('$');if(type!=='scrypt'||!salt||!/^[a-f0-9]{128}$/.test(encoded||''))return false;const hash=await scrypt(password,salt,64,params);return timingSafeEqual(hash,Buffer.from(encoded,'hex'));}
const tokenHash=token=>createHash('sha256').update(token).digest('hex');
export class AuthService{
  constructor({store,cookieName='typeghoda_session',secureCookie=false,onRevoke=()=>{}}){Object.assign(this,{store,cookieName,secureCookie,onRevoke});this.cache=new Map();}
  cookie(token,clear=false){return `${this.cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear?0:604800}${this.secureCookie?'; Secure':''}`;}
  token(req){const part=(req.headers.cookie||'').split(';').map(p=>p.trim()).find(p=>p.startsWith(this.cookieName+'='));const token=part?.slice(this.cookieName.length+1);return /^[a-f0-9]{64}$/.test(token||'')?token:null;}
  async read(req){const token=this.token(req);if(!token)return null;const hash=tokenHash(token),cached=this.cache.get(hash),now=Date.now();if(cached&&cached.expiresAt>now&&cached.checkedAt>now-30000)return cached;const session=await this.store.getSession(hash);if(!session||session.expiresAt<=now){this.cache.delete(hash);return null;}session.checkedAt=now;this.cache.set(hash,session);return session;}
  async revoke(req){const token=this.token(req);if(!token)return;const hash=tokenHash(token);await this.store.deleteSession(hash);this.cache.delete(hash);this.onRevoke(hash);}
  async enter(req,{username,password},create=false){
    if(typeof username!=='string'||!usernameKey(username))throw new AuthError('Enter your username.',400);
    if(typeof password!=='string')throw new AuthError('Enter your password.',400);
    const key=usernameKey(username);let account=await this.store.findAccount(key);
    if(create){if(account)throw new AuthError('Username is already taken. Log in instead.',409);account=await this.store.createAccount({id:randomUUID(),username:username.trim(),username_key:key,password_hash:await hashPassword(password)});}
    else{if(!account)throw new AuthError('Invalid username. Create an account first.');if(!await verifyPassword(password,account.password_hash))throw new AuthError('Wrong password. Try again.');}
    await this.revoke(req);
    const token=randomBytes(32).toString('hex'),hash=tokenHash(token),expiresAt=Date.now()+604800000,user={id:account.id,username:account.username};
    await this.store.createSession({token_hash:hash,player_id:user.id,expires_at:new Date(expiresAt).toISOString()});this.cache.set(hash,{hash,user,expiresAt,checkedAt:Date.now()});return {user,cookie:this.cookie(token)};
  }
}
