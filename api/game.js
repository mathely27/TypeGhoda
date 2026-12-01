import handler from '../server.js';
export default function game(req,res){const url=new URL(req.url,'http://localhost'),route=url.searchParams.get('route');if(route)req.url='/api/'+route;return handler(req,res);}
