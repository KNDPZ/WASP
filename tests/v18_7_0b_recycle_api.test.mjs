import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import crypto from 'node:crypto';
function setup(){
 const sql=new DatabaseSync(':memory:');
 class Q{constructor(s,a=[]){this.s=s;this.a=a}bind(...a){return new Q(this.s,a)}async first(){return sql.prepare(this.s).get(...this.a)||null}async all(){return {results:sql.prepare(this.s).all(...this.a)}}async run(){return sql.prepare(this.s).run(...this.a)}}
 const db={prepare:s=>new Q(s),batch:async a=>{sql.exec('BEGIN');try{const o=[];for(const q of a)o.push(await q.run());sql.exec('COMMIT');return o;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB:db,SCANNER_SECRET:'scanner-secret',WASP_RUNTIME:'docker',WASP_RECYCLE_FOLDER:'',WASP_RECYCLE_WRITABLE_ROOTS:'/music2',
  MUSIC:{head:async()=>null,get:async()=>null,list:async()=>({objects:[]})},ASSETS:{fetch:async()=>new Response('missing',{status:404})}};
 const state={moved:0,restored:0,present:true,marker:'00000000-0000-4000-8000-000000000001'};
 async function api(method,p,b,token='',extraHeaders={}){
  const r=await worker.fetch(new Request('https://wasp.test'+p,{method,headers:{...(token?{cookie:'sid='+token}:{}),...(b?{'content-type':'application/json'}:{}),...extraHeaders},body:b?JSON.stringify(b):undefined}),env,{waitUntil:()=>{}});
  return {status:r.status,data:await r.json().catch(()=>null)};
 }
 async function admin(){const token=crypto.randomUUID();const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,NULL)').run(digest,Date.now()+900000,'admin');return token;}
 const oldFetch=globalThis.fetch;
 const gateway=async (input,options={})=>{
  const op=new URL(String(input)).pathname;
  const b=JSON.parse(options.body||'{}');
  if(op.endsWith('/status')||op.endsWith('/initialize'))return Response.json({ready:true,mount:'/wasp-recycle',marker:state.marker});
  if(op.endsWith('/present'))return Response.json({ready:true,marker:state.marker,present:b.records.map(r=>r.id)});
  if(op.endsWith('/move')){state.moved++;return Response.json({ok:true,name:b.recycle_id+'.mp3'});}
  if(op.endsWith('/restore')){state.restored++;return Response.json({ok:true,restored_path:b.original_path,reindex_scheduled:true});}
  return Response.json({error:'Not a test endpoint'},{status:404});
 };
 return {sql,env,api,admin,state,gateway,oldFetch};
}
test('recycle is opt-in, admin-only, and a mounted directory is required',async()=>{
 const f=setup();await f.api('GET','/api/tracks');const admin=await f.admin();globalThis.fetch=f.gateway;
 try{
  assert.equal((await f.api('GET','/api/admin/duplicates/recycle/settings')).status,403);
  const off=await f.api('GET','/api/admin/duplicates/recycle/settings',null,admin);
  assert.equal(off.status,200);assert.equal(off.data.enabled,false);
  assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:true},admin)).status,409);
  f.env.WASP_RECYCLE_FOLDER='/data/recycle';
  assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:true},admin)).status,200);
  assert.equal((await f.api('GET','/api/admin/duplicates/recycle/settings',null,admin)).data.enabled,true);
 }finally{globalThis.fetch=f.oldFetch;}
});
test('only consolidated non-master exact folder duplicates are recycled and recoverable',async()=>{
 const f=setup();await f.api('GET','/api/tracks');const token=await f.admin();globalThis.fetch=f.gateway;
 try{
  const hash='a'.repeat(64),master='folder-'+'b'.repeat(40),source='folder-'+'c'.repeat(40);
  const add=(id,pathname)=>{
   f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at,plays) VALUES(?,?,?,?,?,0)').run(id,'Bulls on Parade','Rage Against the Machine','',Date.now());
   f.sql.prepare('INSERT INTO file_fingerprints(track_id,sha256,size,mtime_ms,source_path,scanned_at) VALUES(?,?,?,?,?,?)').run(id,hash,10,1,pathname,Date.now());
  };
  add(master,'/music/Master.mp3');add(source,'/music2/Song.mp3');
  await f.api('GET','/api/admin/duplicates',null,token);
  f.sql.prepare('INSERT INTO duplicate_masters VALUES(?,?,?)').run(hash,master,Date.now());
  f.env.WASP_RECYCLE_FOLDER='/data/recycle';
  const off=await f.api('POST','/api/admin/duplicates/recycle/move',{track_id:source,confirm:'move to recycle bin'},token);
  assert.equal(off.status,409);assert.equal(f.state.moved,0);
  assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:true},token)).status,200);
  assert.equal((await f.api('POST','/api/admin/duplicates/recycle/move',{track_id:master,confirm:'move to recycle bin'},token)).status,409);
  // Playlist reference must be consolidated first.
  f.sql.prepare('INSERT INTO playlists(id,name,created_at) VALUES(?,?,?)').run('p','Playlist',1);
  f.sql.prepare('INSERT INTO playlist_tracks(playlist_id,track_id,added_at) VALUES(?,?,?)').run('p',source,1);
  assert.equal((await f.api('POST','/api/admin/duplicates/recycle/move',{track_id:source,confirm:'move to recycle bin'},token)).status,409);
  f.sql.prepare('DELETE FROM playlist_tracks WHERE track_id=?').run(source);
  const moved=await f.api('POST','/api/admin/duplicates/recycle/move',{track_id:source,confirm:'move to recycle bin'},token);
  assert.equal(moved.status,200,JSON.stringify(moved));
  assert.equal(f.state.moved,1);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks WHERE id=?').get(master).n,1);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks WHERE id=?').get(source).n,0);
  assert.equal(f.sql.prepare('SELECT state FROM duplicate_recycle_items').get().state,'recycled');
  assert.equal((await f.api('DELETE','/api/admin/duplicates/'+master,{confirm:'delete duplicate'},token)).status,409);
  const page=await f.api('GET','/api/admin/duplicates/recycle/items',null,token);
  assert.equal(page.status,200);assert.equal(page.data.total,1);
  const id=page.data.items[0].id;
  assert.equal((await f.api('POST','/api/admin/duplicates/recycle/recover',{id,confirm:'recover'},token)).status,200);
  assert.equal(f.state.restored,1);
  assert.equal(f.sql.prepare('SELECT state FROM duplicate_recycle_items').get().state,'restored');
  f.state.marker='00000000-0000-4000-8000-000000000002';
  const changed=await f.api('GET','/api/admin/duplicates/recycle/settings',null,token);
  assert.equal(changed.data.storage.ready,false);
  assert.equal((await f.api('POST','/api/admin/duplicates/recycle/move',{track_id:source,confirm:'move to recycle bin'},token)).status,409);
 }finally{globalThis.fetch=f.oldFetch;}
});

test('recycle writes accept only explicitly trusted public bridge origins',async()=>{
 const f=setup();await f.api('GET','/api/tracks');const admin=await f.admin();globalThis.fetch=f.gateway;
 try{
   const real={'origin':'http://nullsec.site:8080','sec-fetch-site':'same-origin'};
   const evil={'origin':'https://untrusted.example','sec-fetch-site':'same-origin'};
   const cross={'origin':'http://nullsec.site:8080','sec-fetch-site':'cross-site'};
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,real)).status,403);
   f.env.WASP_ADMIN_TRUSTED_ORIGINS='https://s1.playy.online,http://nullsec.site:8080';
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,real)).status,200);
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,evil)).status,403);
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,cross)).status,403);
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,{'origin':'https://wasp.test'})).status,200);
   // Invalid administrator configuration never grants additional origins.
   f.env.WASP_ADMIN_TRUSTED_ORIGINS='javascript:alert(1),https://untrusted.example/other';
   assert.equal((await f.api('PUT','/api/admin/duplicates/recycle/settings',{enabled:false},admin,evil)).status,403);
 }finally{globalThis.fetch=f.oldFetch;}
});
