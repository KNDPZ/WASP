// Loopback only. In-memory SQLite and the production Worker request handler.
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fixture} from './delta-fixture.mjs';
const f=fixture();
const server=http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0];
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<audio id="audio"></audio>');}
 if(['/v19-delta.mjs','/v19-fast-home.mjs'].includes(path)){
  res.setHeader('Content-Type','text/javascript');return res.end(readFileSync(new URL('../public'+path,import.meta.url)));
 }
 if(path==='/change'){f.db.exec("DELETE FROM tracks WHERE id='song-69';UPDATE tracks SET plays=800 WHERE id='song-68'");return res.end('ok');}
 if(path==='/hide'){f.db.exec("INSERT INTO delist_rules VALUES('1','artist','artist 3','','Artist 3','',1,1)");return res.end('ok');}
 if(path==='/off'){f.config.WASP_V19_BROWSER_DELTA_CACHE='0';return res.end('ok');}
 if(!path.startsWith('/api/v19/')){res.writeHead(404);return res.end();}
 const r=await f.call(req.url,req.headers);
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());
});
server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
