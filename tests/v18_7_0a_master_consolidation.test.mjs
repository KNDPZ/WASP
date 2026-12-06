import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import {ensureTelemetrySchema} from '../src/telemetry.js';
function fixture(){
 const sql=new DatabaseSync(':memory:');
 class Q{constructor(s,a=[]){this.s=s;this.a=a}bind(...a){return new Q(this.s,a)}async first(){return sql.prepare(this.s).get(...this.a)||null}async all(){return {results:sql.prepare(this.s).all(...this.a)}}async run(){return {meta:{changes:sql.prepare(this.s).run(...this.a).changes}}}}
 const DB={prepare:s=>new Q(s),batch:async a=>{sql.exec('BEGIN');try{const r=[];for(const q of a)r.push(await q.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const files=new Map(),deleted=[];
 const env={DB,SCANNER_SECRET:'scanner-secret',WASP_RUNTIME:'docker',WASP_DUPLICATE_WRITABLE_ROOTS:'/music2',
   MUSIC:{head:async id=>files.get(id)||null,get:async()=>null,delete:async id=>deleted.push(id),list:async()=>({objects:[]})},
   ASSETS:{fetch:async()=>new Response('missing',{status:404})}};
 async function api(method,path,body,token=''){
   const res=await worker.fetch(new Request('https://wasp.test'+path,{method,headers:{...(token?{cookie:'sid='+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env,{waitUntil:()=>{}});
   return {status:res.status,data:await res.json().catch(()=>null)};
 }
 async function admin(){const token=crypto.randomUUID();const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,NULL)').run(digest,Date.now()+900000,'admin');return token;}
 return {sql,env,files,deleted,api,admin};
}
const fid=s=>'folder-'+s.repeat(40),sha=s=>s.repeat(64);
function folder(f,id,hash,plays){f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at,plays) VALUES(?,?,?,?,?,?)').run(id,'Song','Band','Album',Date.now(),plays);f.sql.prepare('INSERT INTO file_fingerprints(track_id,sha256,size,mtime_ms,source_path,scanned_at) VALUES(?,?,?,?,?,?)').run(id,hash,1024,1,'/music2/'+id+'.mp3',Date.now());}
async function setup(){
 const f=fixture();await f.api('GET','/api/tracks');const token=await f.admin();await f.api('GET','/api/admin/duplicates',null,token);const a=fid('a'),b=fid('b'),c=fid('c'),hash=sha('a');
 folder(f,a,hash,5);folder(f,b,hash,7);folder(f,c,hash,11);
 f.sql.prepare('INSERT INTO duplicate_masters(sha256,track_id,selected_at) VALUES(?,?,?)').run(hash,a,Date.now());
 await ensureTelemetrySchema(f.env);
 const origin=f.sql.prepare("SELECT value FROM settings WHERE key='telemetry_instance_id'").get()?.value;
 return {f,token,a,b,c,hash,origin};
}
function fakeGateway(){return async input=>{
  const path=new URL(String(input)).pathname;
  if(path==='/_internal/track-availability')return Response.json({items:Object.fromEntries(['a','b','c'].map(t=>[fid(t),{available:true}]))});
  if(path==='/_internal/duplicate-survivor-verify')return Response.json({verified:true});
  return Response.json({error:'no match'},{status:404});
};}

test('individual consolidation merges playlist/history/reactions/ratings into Master without touching audio',async()=>{
 const {f,token,a,b,c,hash,origin}=await setup();const old=globalThis.fetch;globalThis.fetch=fakeGateway();
 try{
  for(const [pid,id,at] of [['p1',a,50],['p1',b,20],['p2',c,30]]){
    f.sql.prepare('INSERT OR IGNORE INTO playlists(id,name,created_at) VALUES(?,?,?)').run(pid,pid,1);
    f.sql.prepare('INSERT INTO playlist_tracks(playlist_id,track_id,added_at) VALUES(?,?,?)').run(pid,id,at);
  }
  f.sql.prepare('INSERT INTO user_playlists(id,user_id,name,created_at) VALUES(?,?,?,?)').run('u1','user1','Favorite',1);
  f.sql.prepare('INSERT INTO user_playlist_tracks(playlist_id,track_id,added_at) VALUES(?,?,?)').run('u1',b,12);
  f.sql.prepare('INSERT INTO reactions(track_id,voter,kind) VALUES(?,?,?)').run(a,'alice','heart');
  f.sql.prepare('INSERT INTO reactions(track_id,voter,kind) VALUES(?,?,?)').run(b,'alice','heart');
  f.sql.prepare('INSERT INTO reactions(track_id,voter,kind) VALUES(?,?,?)').run(c,'bob','heart');
  f.sql.prepare('INSERT INTO reactions(track_id,voter,kind) VALUES(?,?,?)').run(a,'alice','like');
  f.sql.prepare('INSERT INTO reactions(track_id,voter,kind) VALUES(?,?,?)').run(b,'alice','dislike');
  f.sql.prepare('INSERT INTO user_song_reactions(user_id,track_id,kind) VALUES(?,?,?)').run('user1',c,'heart');
  f.sql.prepare('CREATE TABLE IF NOT EXISTS star_votes(target_type TEXT,target_key TEXT,voter TEXT,stars INTEGER,updated_at INTEGER,PRIMARY KEY(target_type,target_key,voter))').run();
  f.sql.prepare('INSERT INTO star_votes VALUES(?,?,?,?,?)').run('track',a,'user1',5,1);
  f.sql.prepare('INSERT INTO star_votes VALUES(?,?,?,?,?)').run('track',b,'user1',2,2);
  f.sql.prepare('INSERT INTO star_votes VALUES(?,?,?,?,?)').run('track',c,'user2',4,3);
  f.sql.prepare('INSERT INTO recent_listens(id,track_id,origin,title,played_at) VALUES(?,?,?,?,?)').run('listen1',b,'','Song',123);
  f.sql.prepare('INSERT INTO telemetry_events(origin_id,event_id,played_at,track_id,title) VALUES(?,?,?,?,?)').run(origin,'ev1',123,c,'Song');
  const unauth=await f.api('GET','/api/admin/duplicates/consolidate/preview?sha='+hash);
  assert.equal(unauth.status,403);
  const preview=await f.api('GET','/api/admin/duplicates/consolidate/preview?sha='+hash,null,token);
  assert.equal(preview.status,200,JSON.stringify(preview));assert.equal(preview.data.summary.plays_to_transfer,18);
  assert.equal(preview.data.summary.playlist_references,2);
  const wrongMaster=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:b,confirm:'consolidate into master'},token);
  assert.equal(wrongMaster.status,409);
  const done=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:a,confirm:'consolidate into master'},token);
  assert.equal(done.status,200,JSON.stringify(done));
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(a).plays,23);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(b).plays,0);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(c).plays,0);
  const p1=f.sql.prepare('SELECT track_id,added_at FROM playlist_tracks WHERE playlist_id=?').get('p1');assert.equal(p1.track_id,a);assert.equal(p1.added_at,20);
  assert.equal(f.sql.prepare('SELECT track_id FROM playlist_tracks WHERE playlist_id=?').get('p2').track_id,a);
  assert.equal(f.sql.prepare('SELECT track_id FROM user_playlist_tracks WHERE playlist_id=?').get('u1').track_id,a);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM reactions WHERE kind=?').get('heart').n,2,'distinct voters retained');
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM reactions WHERE kind=?').get('dislike').n,0,'master conflicting preference wins');
  assert.equal(f.sql.prepare('SELECT track_id FROM recent_listens').get().track_id,a);
  assert.equal(f.sql.prepare('SELECT track_id FROM telemetry_events WHERE event_id=?').get('ev1').track_id,a);
  assert.equal(f.sql.prepare('SELECT stars FROM star_votes WHERE target_key=? AND voter=?').get(a,'user1').stars,5);
  assert.equal(f.sql.prepare('SELECT stars FROM star_votes WHERE target_key=? AND voter=?').get(a,'user2').stars,4);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks').get().n,3);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM file_fingerprints').get().n,3);
  assert.deepEqual(f.deleted,[]);
  const repeat=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:a,confirm:'consolidate into master'},token);
  assert.equal(repeat.status,200);assert.equal(repeat.data.unchanged,true);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(a).plays,23,'not double counted');
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM duplicate_consolidation_log').get().n,1);
 }finally{globalThis.fetch=old;f.sql.close();}
});

test('no references move when active playback is present or no master is selected',async()=>{
 const {f,token,a,b,hash}=await setup();const old=globalThis.fetch;globalThis.fetch=fakeGateway();
 try{
  f.sql.prepare('UPDATE tracks SET plays=9 WHERE id=?').run(b);
  f.sql.prepare('INSERT INTO active_streams(session_id,origin,track_id,expires_at) VALUES(?,?,?,?)').run('active','',''+b,Date.now()+100000);
  const blocked=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:a,confirm:'consolidate into master'},token);
  assert.equal(blocked.status,409);assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(b).plays,9);
  f.sql.prepare('DELETE FROM active_streams').run();f.sql.prepare('DELETE FROM duplicate_masters').run();
  const noMaster=await f.api('GET','/api/admin/duplicates/consolidate/preview?sha='+hash,undefined,token);
  assert.equal(noMaster.status,409);
 }finally{globalThis.fetch=old;f.sql.close();}
});

test('UI positions and no file-deletion operations in consolidation path',()=>{
 const html=readFileSync(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
 const code=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 assert.match(html,/id="hashScanClear"[\s\S]{0,330}id="duplicateBulkConsolidate"/);
 assert.match(js,/data-duplicate-consolidate/);
 assert.match(js,/data-consolidation-select/);
 assert.match(js,/confirm:'consolidate into master'/);
 const api=code.slice(code.indexOf("if(path==='/api/admin/duplicates/consolidate/preview'"),code.indexOf('// Master selection is non-destructive'));
 assert.doesNotMatch(api,/env\.MUSIC\.delete|_internal\/duplicates\/delete/);
});

test('changed duplicate file fails SHA-256 verification and cannot transfer references',async()=>{
 const {f,token,a,b,hash}=await setup();const old=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{
  const pathname=new URL(String(input)).pathname;
  if(pathname==='/_internal/track-availability')return Response.json({items:{[a]:{available:true},[b]:{available:true},[fid('c')]:{available:true}}});
  if(pathname==='/_internal/duplicate-survivor-verify'){
    const id=JSON.parse(init.body).id;return Response.json({verified:id!==b},{status:id===b?409:200});
  }
  return Response.json({error:'unknown'},{status:404});
 };
 try{
  f.sql.prepare('UPDATE tracks SET plays=9 WHERE id=?').run(b);
  const answer=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:a,confirm:'consolidate into master'},token);
  assert.equal(answer.status,409,JSON.stringify(answer));
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(b).plays,9);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(a).plays,5);
  assert.deepEqual(f.deleted,[]);
 }finally{globalThis.fetch=old;f.sql.close();}
});

test('database write error rolls back all already staged playlist and history transfers',async()=>{
 const {f,token,a,b,hash}=await setup();const old=globalThis.fetch;globalThis.fetch=fakeGateway();
 try{
  f.sql.prepare('INSERT INTO playlists(id,name,created_at) VALUES(?,?,?)').run('rollback','Rollback',1);
  f.sql.prepare('INSERT INTO playlist_tracks(playlist_id,track_id,added_at) VALUES(?,?,?)').run('rollback',b,20);
  f.sql.prepare('CREATE TRIGGER fail_master_plays BEFORE UPDATE OF plays ON tracks WHEN NEW.id=\''+a+'\' BEGIN SELECT RAISE(ABORT,\'test rollback\'); END').run();
  const answer=await f.api('POST','/api/admin/duplicates/consolidate',{sha:hash,master_id:a,confirm:'consolidate into master'},token);
  assert.equal(answer.status,409);
  assert.equal(f.sql.prepare('SELECT track_id FROM playlist_tracks WHERE playlist_id=?').get('rollback').track_id,b);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(b).plays,7);
  assert.equal(f.sql.prepare('SELECT plays FROM tracks WHERE id=?').get(a).plays,5);
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM duplicate_consolidation_log').get().n,0);
  assert.deepEqual(f.deleted,[]);
 }finally{globalThis.fetch=old;f.sql.close();}
});
