// Provider configuration is private to this installation. No provider URLs are fetched by the server.
const KEY = 'website_guest_ads_h0';
const defaults = {enabled:false, guestNotice:true, signedInAdFree:true, tags:[], worker:''};
const headers = {'cache-control':'private, no-store', vary:'Cookie', 'x-content-type-options':'nosniff'};
const reply = (value,status=200) => Response.json(value,{status,headers});
async function read(db){
  const row=await db.prepare('SELECT value FROM settings WHERE key=?').bind(KEY).first();
  return row ? JSON.parse(row.value) : {...defaults};
}
export function validateAds(input){
  if(!input || typeof input.enabled!=='boolean' || typeof input.guestNotice!=='boolean' ||
     !Array.isArray(input.tags) || input.tags.length>12 || typeof input.worker!=='string' ||
     new TextEncoder().encode(input.worker).length>131072) throw Error('Invalid settings or worker exceeds 128 KiB.');
  if(input.worker.includes("importScripts('/api/ads/provider-worker.js')"))throw Error("Upload the provider's original worker file.");
  const tags=input.tags.map(tag=>{
    if(typeof tag?.title!=='string'||!tag.title.trim()||tag.title.length>100||
       typeof tag.code!=='string'||!tag.code.trim()||tag.code.length>32768||
       !/^\s*<script\b/i.test(tag.code)||!/<\/script>\s*$/i.test(tag.code))
      throw Error('Give each ad a title and a script tag of up to 32 KiB.');
    if(tag.head===true){
      // Explicit opt-in for one trusted, external HTTPS loader with no inline handlers.
      const parts=tag.code.trim().match(/^<script((?:\s+(?:async|defer|data-[\w-]+(?:=(?:"[^"<>]*"|'[^'<>]*'))?|src=(?:"https:\/\/[^"<>\s]+"|'https:\/\/[^'<>\s]+')))+)\s*>\s*<\/script>$/i);
      if(!parts||parts[1].match(/\ssrc=/gi)?.length!==1)
        throw Error('Head placement needs one external HTTPS script with src, optional async, defer or data attributes.');
    }
    return {title:tag.title.trim(),code:tag.code.trim(),...(tag.head===true?{head:true}:{})};
  });
  if(tags.filter(t=>t.head).length>1)throw Error('Choose just one website head tag.');
  if(input.enabled&&!tags.length)throw Error('Add a provider tag before enabling ads.');
  return {...defaults,enabled:input.enabled,guestNotice:input.guestNotice,tags,worker:input.worker};
}
export async function adminAds(req,db,auth){
  if(auth?.role!=='admin'||!auth.token)return reply({error:'Admin session required.'},403);
  const site=req.headers.get('sec-fetch-site');
  if((site&&site!=='same-origin'&&site!=='none')||req.headers.get('origin')==='null')
    return reply({error:'Open settings from this WASP server.'},403);
  // The Docker gateway rewrites Host. Require a same-origin read tied to the current session.
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('WASP:ads:write:v1:'+auth.token));
  const csrf=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  if(req.method==='GET')return reply({...await read(db),csrf});
  if(req.method!=='PUT')return reply({error:'Method unavailable'},405);
  if(req.headers.get('x-wasp-ads-token')!==csrf)return reply({error:'Reload ADS settings for the current admin session.'},403);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply({error:'JSON required'},415);
  let settings;
  try{settings=validateAds(await req.json());}catch(e){return reply({error:e.message},400);}
  await db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').bind(KEY,JSON.stringify(settings)).run();
  return reply({ok:true});
}
export async function guestAds(req,db,auth){
  const path=new URL(req.url).pathname;
  if(req.method!=='GET')return reply({},405);
  const cfg=auth?defaults:await read(db);
  if(path==='/api/ads/guest')return reply({enabled:cfg.enabled,guestNotice:cfg.enabled&&cfg.guestNotice,headSlot:cfg.enabled?cfg.tags.findIndex(t=>t.head):-1,slots:cfg.enabled?cfg.tags.length:0,worker:cfg.enabled&&!!cfg.worker});
  if(!cfg.enabled)return new Response(null,{status:404,headers});
  if(req.headers.get('Service-Worker')==='script')return new Response(null,{status:403,headers});
  if(path==='/api/ads/provider-worker.js')return new Response(cfg.worker,{headers:{...headers,'content-type':'text/javascript','service-worker-allowed':'/guest-ads/'}});
  const match=path.match(/^\/api\/ads\/frame\/(\d+)$/);
  const dest=req.headers.get('Sec-Fetch-Dest');
  if(dest&&dest!=='iframe')return new Response(null,{status:404,headers});
  if(!match||!cfg.tags[Number(match[1])]||cfg.tags[Number(match[1])].head)return new Response(null,{status:404,headers});
  return new Response('<!doctype html><html><head><base href="/">'+cfg.tags[Number(match[1])].code+'</head><body style="margin:0"></body></html>',{
    headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':"frame-ancestors 'self'; object-src 'none'; base-uri 'self'",'referrer-policy':'strict-origin-when-cross-origin'}});
}

import {guardGuestPush} from './guest-worker.mjs';
export async function rootWorker(req,db,session){
  if(!['GET','HEAD'].includes(req.method))return reply({},405);
  let cfg;
  try{cfg=await read(db);}catch{return reply({error:'Worker storage unavailable'},503);}
  let active=cfg.enabled&&!!cfg.worker;
  // File downloads expose the original bytes. Worker installation adds session checks
  // to that same source so a push cannot rely on the session at install time.
  const installing=req.headers.get('service-worker')==='script'||req.headers.get('sec-fetch-dest')==='serviceworker';
  if(active&&installing&&session){
    try{if(await session())active=false;}catch{return reply({error:'Session unavailable'},503);}
  }
  const source=active?(installing?guardGuestPush+'\n':'')+cfg.worker:
    "self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));";
  return new Response(req.method==='HEAD'?null:new TextEncoder().encode(source),{headers:{
    ...headers,vary:'Cookie, Service-Worker, Sec-Fetch-Dest','service-worker-allowed':'/',
    'content-type':'text/javascript; charset=utf-8','x-wasp-worker':active?'provider':'disabled'
  }});
}

export async function guestShell(req,db,response,session){
  if(response.status!==200)return response;
  const h=new Headers(response.headers);
  h.set('cache-control','private, no-store');h.append('vary','Cookie');
  for(const key of ['etag','last-modified','content-length'])h.delete(key);
  const plain=()=>new Response(response.body,{headers:h});
  if(req.method!=='GET'||!db)return plain();
  let tag;
  try{
    if(await session())return plain();
    const cfg=await read(db);
    tag=cfg.enabled&&cfg.tags.find(t=>t.head);
  }catch{return plain();}
  if(!tag)return plain();
  const html=await response.text();
  h.delete('content-encoding');
  return new Response(html.replace(/<head>/i,head=>head+tag.code+'\n<meta name="wasp-guest-head" content="active">'),{headers:h});
}
