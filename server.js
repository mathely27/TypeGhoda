import {config} from './config.js';
import {SupabaseStore} from './database.js';
import {AuthService} from './auth.js';
import {LiveGame} from './live.js';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('./public/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.glb':'model/gltf-binary','.woff2':'font/woff2','.json':'application/json','.txt':'text/plain'};
const json=(res,status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify({...data,receivedAt:res.receivedAt,serverNow:Date.now()}));};
export function createHandler({store=new SupabaseStore({url:config.supabaseUrl,key:config.supabaseKey}),cookieName=config.cookieName,secureCookie=config.secureCookie}={}){
  // Authentication and game state are read from shared Supabase records on every request.
  const auth=new AuthService({store,cookieName,secureCookie}),live=new LiveGame(store);
  return async(req,res)=>{
    res.receivedAt=Date.now();
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/api/auth/session'&&req.method==='GET'){const session=await auth.read(req);return json(res,session?200:401,session?{user:session.user}:{error:'Please log in.'});}
      if(url.pathname.startsWith('/api/')){
        if(req.method!=='POST')return json(res,405,{error:'Use the updated game client.'});
        if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return json(res,403,{error:'Invalid request origin.'});
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>24000)return json(res,413,{error:'Request is too large.'});}
        const data=JSON.parse(body||'{}');if(!data||typeof data!=='object'||Array.isArray(data))return json(res,400,{error:'Invalid request.'});
        if(['/api/auth/login','/api/auth/register'].includes(url.pathname)){const result=await auth.enter(req,data,url.pathname.endsWith('/register'));return json(res,200,{user:result.user},{'Set-Cookie':result.cookie});}
        if(url.pathname==='/api/auth/logout'){await auth.revoke(req);return json(res,200,{ok:true},{'Set-Cookie':auth.cookie('',true)});}
        const session=await auth.read(req);if(!session)return json(res,401,{error:'Please log in.'});
        let result;
        if(url.pathname==='/api/key')result=await live.keys(session,data);
        else if(url.pathname==='/api/race/state')result=await live.state(session,data);
        else result=await live.lobby(session,data,url.pathname.slice(5));
        return json(res,200,result);
      }
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
      const filename=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!filename.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
      const file=await readFile(filename);res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream','Cache-Control':filename.includes('/vendor/')?'public, max-age=86400':'no-cache'});res.end(req.method==='HEAD'?undefined:file);
    }catch(e){return json(res,e.status||(e.code==='ENOENT'?404:400),{error:e.code==='ENOENT'?'Not found.':e instanceof SyntaxError?'Invalid request.':e.message||'Invalid request.'});}
  };
}
const handler=createHandler();
export default handler;
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=http.createServer(handler);
  server.listen(Number(process.env.PORT)||3000,process.env.HOST||'0.0.0.0',()=>console.log(`Gallop Type is running at http://localhost:${server.address().port}`));
}
