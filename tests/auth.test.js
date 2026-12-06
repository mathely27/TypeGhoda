import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthService,hashPassword,verifyPassword} from '../auth.js';
import {SupabaseStore} from '../database.js';
import {mockSupabase} from './helpers/supabase.mjs';
for(const create of [false,true])test(`${create?'signup':'login'} requires a password before accessing accounts or sessions`,async()=>{
  const auth=new AuthService({store:{}});
  for(const password of [undefined,null,123,'','   ','\t\n'])await assert.rejects(
    auth.enter({headers:{}},{username:'Player',password},create),
    error=>error.status===400&&error.message==='Enter your password.'
  );
});
test('short passwords are hashed and only the exact password verifies',async()=>{const hash=await hashPassword('123');assert.notEqual(hash,'123');assert.ok(hash.startsWith('scrypt$'));assert.equal(await verifyPassword('123',hash),true);assert.equal(await verifyPassword('124',hash),false);assert.equal(await verifyPassword('123','broken'),false);assert.notEqual(hash,await hashPassword('123'));});
test('Supabase-backed accounts verify returning logins and sessions survive a new server instance',async t=>{const mock=await mockSupabase();t.after(mock.close);const store=new SupabaseStore({url:mock.url,key:'test-key'}),auth=new AuthService({store});const result=await auth.enter({headers:{}},{username:'Bruno',password:'123'},true);assert.equal(result.user.username,'Bruno');assert.equal(mock.accounts.size,1);const req={headers:{cookie:result.cookie.split(';')[0]}};assert.ok(result.cookie.includes('HttpOnly'));const restored=new AuthService({store});assert.equal((await restored.read(req)).user.id,result.user.id);await assert.rejects(auth.enter({headers:{}},{username:'bruno',password:'wrong'}),/Wrong password/);await assert.rejects(auth.enter({headers:{}},{username:'missing',password:'123'}),/Invalid username/);await assert.rejects(auth.enter({headers:{}},{username:'BRUNO',password:'123'},true),/already taken/);const login=await auth.enter({headers:{}},{username:'bruno',password:'123'});assert.equal(login.user.id,result.user.id);await restored.revoke(req);assert.equal(await restored.read(req),null);assert.equal(mock.accounts.size,1);});
