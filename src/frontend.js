import {files,shell} from './frontend-manifest.js';
import {v19Configuration} from './v19-performance.js';

const miss=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
async function immutable(req,env,path){
 if(!Object.hasOwn(files,path))return miss();
 // Read the complete canonical representation. Never cache a range, a login
 // page, an SPA fallback or mismatched bytes after a partial upload.
 const url=new URL(req.url);
 url.search='';
 const raw=await env.ASSETS.fetch(new Request(url));
 if(raw.status!==200||raw.headers.has('set-cookie')||raw.headers.has('content-range'))return miss();
 const bytes=await raw.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 if(hex!==files[path])return miss();
 const mime={js:'text/javascript',css:'text/css',webp:'image/webp',gif:'image/gif',png:'image/png'};
 return new Response(req.method==='HEAD'?null:bytes,{headers:{
  'Content-Type':mime[path.split('.').pop()],
  'Cache-Control':'public, max-age=31536000, immutable',
  'X-Content-Type-Options':'nosniff'
 }});
}
export function frontendResponse(req,env){
 const url=new URL(req.url);
 if(url.pathname.startsWith('/wasp-static/')){
   if(!['GET','HEAD'].includes(req.method))return miss();
   return immutable(req,env,url.pathname);
 }
 if(!['/','/index.html'].includes(url.pathname)||!['GET','HEAD'].includes(req.method))return null;
 if(!v19Configuration(env).features.frontendAssets.enabled||url.searchParams.get('wasp_assets')==='0')
   return env.ASSETS.fetch(req);
 return new Response(req.method==='HEAD'?null:shell,{headers:{
   'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-WASP-Frontend':'bundle'
 }});
}
