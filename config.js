import {existsSync} from 'node:fs';
import {loadEnvFile} from 'node:process';
import {fileURLToPath} from 'node:url';
const envFile=fileURLToPath(new URL('./.env',import.meta.url));
if(process.env.GAME_IGNORE_ENV!=='1'&&existsSync(envFile))loadEnvFile(envFile);
export const config={supabaseUrl:process.env.SUPABASE_URL||'',supabaseKey:process.env.SUPABASE_SECRET_KEY||'',cookieName:process.env.SESSION_COOKIE||'typeghoda_session',secureCookie:process.env.COOKIE_SECURE==='1'};
