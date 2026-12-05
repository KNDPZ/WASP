import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';

function fixture(){
 const sql=new DatabaseSync(':memory:');
 class Q{constructor(s,a=[]){this.s=s;this.a=a}bind(...a){return new Q(this.s,a)}async first(){return sql.prepare(this.s).get(...this.a)||null}async all(){return {results:sql.prepare(this.s).all(...this.a)}}async run(){return {meta:{changes:sql.prepare(this.s).run(...this.a).changes}}}}
 const DB={prepare:s=>new Q(s),batch:async a=>{sql.exec('BEGIN');try{const r=[];for(const q of a)r.push(await q.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const files=new Map(),deleted=[];
 const env={DB,SCANNER_SECRET:'test-secret',WASP_RUNTIME:'docker',WASP_DUPLICATE_WRITABLE_ROOTS:'/music2',
   MUSIC:{get:async()=>null,head:async(id)=>files.get(id)||null,delete:async(keys)=>{for(const k of(Array.isArray(keys)?keys:[keys])){deleted.push(k);files.delete(k)}},put:async()=>{},list:async()=>({objects:[]})},
   ASSETS:{fetch:async()=>new Response('missing',{status:404})}};
 async function api(method,path,body,token=''){
   const response=await worker.fetch(new Request('https://wasp.test'+path,{method,headers:{...(token?{cookie:'sid='+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env,{waitUntil:()=>{}});
   return {status:response.status,data:await response.json().catch(()=>null)};
 }
 async function admin(){const token=crypto.randomUUID();const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,NULL)').run(digest,Date.now()+900000,'admin');return token;}
 return {sql,env,files,deleted,api,admin};
}
const fId=(s)=>'folder-'+s.repeat(40),sha=(s)=>s.repeat(64);
function addFolder(f,id,hash,path){f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at,plays) VALUES(?,?,?,?,?,0)').run(id,'Same song','Band','Album',Date.now());f.sql.prepare('INSERT INTO file_fingerprints(track_id,sha256,size,mtime_ms,source_path,scanned_at) VALUES(?,?,?,?,?,?)').run(id,hash,100,1,path,Date.now());}
function addUpload(f,id,hash){f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at,plays,hash) VALUES(?,?,?,?,?,0,?)').run(id,'Same song','Band','Album',Date.now(),hash);f.files.set(id,{size:100});}

// This smoke fixture acts like the trusted Docker scanner, not a real filesystem.
const originalFetch=globalThis.fetch;
test('master selection is admin-only, persistent, and never changes playlist/history or files',async()=>{
 const f=fixture(),idA=fId('a'),idB=fId('b'),hash=sha('a');
 globalThis.fetch=async (input,opts)=>{
   const u=new URL(String(input));
   if(u.pathname==='/_internal/track-availability')return Response.json({items:{[idA]:{available:true},[idB]:{available:true}}});
   if(u.pathname==='/_internal/duplicate-survivor-verify')return Response.json({verified:true});
   return Response.json({error:'unknown'},{status:404});
 };
 try{
  await f.api('GET','/api/tracks');const token=await f.admin();
  addFolder(f,idA,hash,'/music2/Band/SongA.mp3');addFolder(f,idB,hash,'/music2/Band/SongB.mp3');
  f.sql.prepare('INSERT INTO playlists(id,name,created_at) VALUES(?,?,?)').run('testlist','Music',Date.now());
  f.sql.prepare('INSERT INTO playlist_tracks(playlist_id,track_id,added_at) VALUES(?,?,?)').run('testlist',idA,Date.now());
  f.sql.prepare('UPDATE tracks SET plays=7 WHERE id=?').run(idB);
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id:idA,sha:hash})).status,403);
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id:idA,sha:sha('d')},token)).status,409,'wrong hash refused');
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id:idA,sha:hash},token)).status,200);
  assert.equal(f.sql.prepare('SELECT track_id FROM duplicate_masters WHERE sha256=?').get(hash).track_id,idA);
  assert.equal(f.sql.prepare('SELECT track_id FROM playlist_tracks').get().track_id,idA);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(idB).plays,7);
  let list=await f.api('GET','/api/admin/duplicates',null,token);
  assert.equal(list.data.groups[0].items.find(x=>x.id===idA).is_master,true);
  assert.equal(list.data.groups[0].items.find(x=>x.id===idA).can_delete,false);
  assert.match(list.data.groups[0].items.find(x=>x.id===idA).reason,/master/i);
  const filename=await f.api('GET','/api/admin/duplicates/filenames?q=SongA',undefined,token);
  assert.equal(filename.status,200);
  assert.equal(filename.data.items[0].is_master,1);
  assert.equal(filename.data.items[0].can_delete,false);
  assert.match(filename.data.items[0].reason,/master/i);
  assert.equal((await f.api('DELETE','/api/admin/duplicates/'+idA,{confirm:'delete duplicate'},token)).status,409);
  assert.equal(f.deleted.length,0);
  const changed=await f.api('POST','/api/admin/duplicates/master',{id:idB,sha:hash},token);
  assert.equal(changed.status,200,JSON.stringify(changed.data));
  list=await f.api('GET','/api/admin/duplicates',null,token);
  assert.equal(list.data.groups[0].items.find(x=>x.id===idB).is_master,true);
  assert.equal(list.data.groups[0].items.find(x=>x.id===idA).is_master,false);
  assert.equal((await f.api('DELETE','/api/admin/duplicates/'+idB,{confirm:'delete duplicate'},token)).status,409);
  assert.equal(f.sql.prepare('SELECT track_id FROM playlist_tracks').get().track_id,idA,'references remain on original track');
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks').get().n,2);
 }finally{globalThis.fetch=originalFetch;f.sql.close();}
});

test('folder verification fails closed and missing/unique copies cannot be selected',async()=>{
 const f=fixture(),idA=fId('c'),idB=fId('d'),hash=sha('b');
 globalThis.fetch=async (input)=>{
   const u=new URL(String(input));
   if(u.pathname==='/_internal/track-availability')return Response.json({items:{[idA]:{available:true},[idB]:{available:true}}});
   if(u.pathname==='/_internal/duplicate-survivor-verify')return Response.json({verified:false},{status:409});
   return Response.json({error:'unknown'},{status:404});
 };
 try{
  await f.api('GET','/api/tracks');const token=await f.admin();
  addFolder(f,idA,hash,'/music2/A.mp3');
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id:idA,sha:hash},token)).status,409);
  addFolder(f,idB,hash,'/music2/B.mp3');
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id:idA,sha:hash},token)).status,409);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM duplicate_masters').get().n,0);
 }finally{globalThis.fetch=originalFetch;f.sql.close();}
});

test('upload master rejects deletion from both duplicate cleanup and normal track deletion',async()=>{
 const f=fixture(),id='fedcba98-7654-4321-8765-0123456789ab',idB='12345678-1234-1234-1234-1234567890ab',hash=sha('c');
 try{
  await f.api('GET','/api/tracks');const token=await f.admin();
  addUpload(f,id,hash);addFolder(f,fId('e'),hash,'/music2/Band/Another copy.mp3');
  assert.equal((await f.api('POST','/api/admin/duplicates/master',{id,sha:hash},token)).status,200);
  assert.equal((await f.api('DELETE','/api/admin/duplicates/'+id,{confirm:'delete duplicate'},token)).status,409);
  assert.equal((await f.api('DELETE','/api/admin/tracks/'+id,undefined,token)).status,409);
  assert.equal(f.deleted.length,0);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks').get().n,2);
  const list=await f.api('GET','/api/admin/duplicates',undefined,token);
  assert.equal(list.data.groups[0].items.find(t=>t.id===id).can_delete,false);
 }finally{f.sql.close();}
});

test('admin UI preserves adjacent Make Master action, with no destructive automatic reference rewrites',()=>{
 const admin=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
 const api=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 assert.match(admin,/data-duplicate-master/);
 assert.match(admin,/Make Master/);
 assert.match(admin,/data-duplicate-delete/);
 assert.match(admin,/duplicate-actions/);
 assert.match(api,/INSERT INTO duplicate_masters/);
 assert.doesNotMatch(api.slice(api.indexOf("if(path==='/api/admin/duplicates/master'"),api.indexOf("if((x=path.match(/^\\/api\\/admin\\/duplicates\\/folder-")),/UPDATE (?:playlist_tracks|recent_listens|user_playlist_tracks)/);
});
