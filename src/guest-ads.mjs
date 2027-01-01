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
    return {title:tag.title.trim(),code:tag.code.trim()};
  });
  if(input.enabled&&!tags.length)throw Error('Add a provider tag before enabling ads.');
  return {...defaults,enabled:input.enabled,guestNotice:input.guestNotice,tags,worker:input.worker};
}
export async function adminAds(req,db){
  if(req.method==='GET')return reply(await read(db));
  if(req.method!=='PUT')return reply({error:'Method unavailable'},405);
  const origin=req.headers.get('Origin');
  if(origin&&origin!==new URL(req.url).origin&&req.headers.get('Sec-Fetch-Site')!=='same-origin')return reply({error:'Request origin mismatch'},403);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  let settings;
  try{settings=validateAds(await req.json());}catch(e){return reply({error:e.message},400);}
  await db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').bind(KEY,JSON.stringify(settings)).run();
  return reply({ok:true});
}
export async function guestAds(req,db,auth){
  const path=new URL(req.url).pathname;
  if(req.method!=='GET')return reply({},405);
  const cfg=auth?defaults:await read(db);
  if(path==='/api/ads/guest')return reply({enabled:cfg.enabled,guestNotice:cfg.enabled&&cfg.guestNotice,slots:cfg.enabled?cfg.tags.length:0,worker:cfg.enabled&&!!cfg.worker});
  if(!cfg.enabled)return new Response(null,{status:404,headers});
  if(req.headers.get('Service-Worker')==='script')return new Response(null,{status:403,headers});
  if(path==='/api/ads/provider-worker.js')return new Response(cfg.worker,{headers:{...headers,'content-type':'text/javascript','service-worker-allowed':'/guest-ads/'}});
  const match=path.match(/^\/api\/ads\/frame\/(\d+)$/);
  const dest=req.headers.get('Sec-Fetch-Dest');
  if(dest&&dest!=='iframe')return new Response(null,{status:404,headers});
  if(!match||!cfg.tags[Number(match[1])])return new Response(null,{status:404,headers});
  return new Response('<!doctype html><html><head><base href="/">'+cfg.tags[Number(match[1])].code+'</head><body style="margin:0"></body></html>',{
    headers:{...headers,'content-type':'text/html;charset=utf-8','content-security-policy':"frame-ancestors 'self'; object-src 'none'; base-uri 'self'",'referrer-policy':'strict-origin-when-cross-origin'}});
}
