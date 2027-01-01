import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {indexHiveShard} from '../src/v19-hive.js';
import {v19Configuration} from '../src/v19-performance.js';
const sql=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE peers(id TEXT PRIMARY KEY,url TEXT,name TEXT,last_ok INTEGER,last_error TEXT);
 CREATE TABLE user_published_peers(id TEXT PRIMARY KEY,url TEXT,name TEXT,last_ok INTEGER,last_error TEXT,user_id TEXT);
 CREATE TABLE user_peer_permissions(user_id TEXT PRIMARY KEY,enabled INTEGER);
 CREATE TABLE peer_catalogue_chunks(peer_id TEXT,kind TEXT,shard INTEGER,body TEXT,PRIMARY KEY(peer_id,kind,shard));`);
 db.exec(sql('migrations/v19_1_0_fts_search.sql'));
 const DB={prepare(q){const stmt=db.prepare(q);let args=[];const w={bind(...a){args=a;return w;},all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args),run:()=>stmt.run(...args)};return w;},async batch(xs){db.exec('BEGIN');try{xs.forEach(x=>x.run());db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}};
 const policy={rules:[]},ctx={readPolicy:async()=>policy,revision:async()=>'localrev',searchEnabled:true,hiveEnabled:true};
 const peer=(id,url='https://'+id+'.example',health=Date.now())=>db.prepare('INSERT INTO peers VALUES(?,?,?,?,NULL)').run(id,url,id,health);
 const shard=(id,n,rows)=>db.prepare("INSERT INTO peer_catalogue_chunks VALUES(?,'tracks',?,?) ON CONFLICT(peer_id,kind,shard) DO UPDATE SET body=excluded.body WHERE body<>excluded.body").run(id,n,JSON.stringify(rows));
 const local=(id,title='Song Local')=>db.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,1,180,0,1)').run(id,title,'Local Artist','["Local Artist"]','Album');
 const migrate=()=>db.exec(sql('scripts/v19_2_1_hive_index.sql'));
 return {db,DB,ctx,policy,peer,shard,local,migrate};
}
const track=(id,title='Song Peer',artist='Peer Artist')=>({id,title,artist,album:'Record',artists:[artist],duration:180});
import {collectionResponse} from '../src/v19-collections.mjs';
import {collectPlaylist,resolveSavedQueue,collectionPage} from '../public/v19-collections.mjs';
function setup(){
 const f=fixture();
 f.db.exec(`CREATE TABLE playlists(id TEXT PRIMARY KEY,name,created_at,cover_v);
 CREATE TABLE playlist_tracks(playlist_id,track_id,added_at);
 CREATE TABLE user_accounts(id TEXT PRIMARY KEY,username);
 CREATE TABLE user_playlists(id TEXT PRIMARY KEY,name,created_at,cover_v,cover_mode,user_id,is_public);
 CREATE TABLE user_playlist_tracks(playlist_id,track_id,added_at);
 CREATE TABLE deleted_duplicate_routes(old_id,new_id);
 CREATE TABLE peer_track_refs(ref,origin,remote_id);
 INSERT INTO playlists VALUES('list','Server',1,0);
 INSERT INTO user_accounts VALUES('a','Alpha');
 INSERT INTO user_playlists VALUES('pub','Public',1,7,'custom','a',1),('priv','Private',2,0,'mosaic','a',0);
 INSERT INTO user_playlist_tracks VALUES('pub','s1',1),('priv','s2',1);`);
 f.ctx={session:null,revision:'one',policy:f.policy,hive:true};
 f.request=q=>collectionResponse(new URL('https://local/api/v19/collection?'+q),f.DB,f.ctx);
 f.read=async q=>{const r=await f.request(q);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');return r.json();};
 for(let i=1;i<=103;i++){
  f.local('s'+i,'Song '+i);
  f.db.prepare('INSERT INTO playlist_tracks VALUES(?,?,?)').run('list','s'+i,i);
 }
 return f;
}
test('collections require explicit opt-in, dependencies and legacy rollback',()=>{
 const flags={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_PROGRESSIVE_BROWSE:'1',WASP_V19_FAST_HOME:'1',WASP_V19_COLLECTIONS:'1'};
 assert.equal(v19Configuration(flags).features.collections.enabled,true);
 for(const k of Object.keys(flags)){const copy={...flags};delete copy[k];assert.equal(v19Configuration(copy).features.collections.enabled,false,k);}
});
test('public listing, custom cover and owner-only detail',async()=>{
 const f=setup(),data=await f.read('scope=users');
 assert.deepEqual(data.items.map(t=>t.id),['pub']);
 assert.equal(data.items[0].cover_url,'/art/user-playlist/pub?v=7');
 assert.equal(data.items[0].preview[0].title,'Song 1');
 for(const session of [null,{role:'user',user_id:'b'},{role:'admin'}]){
  f.ctx.session=session;
  for(const scope of ['detail','mine'])assert.equal((await f.request('scope='+scope+'&id=priv')).status,404);
 }
 f.ctx.session={role:'user',user_id:'a'};
 assert.equal((await f.read('scope=mine&id=priv')).items[0].id,'s2');
 assert.equal((await f.request('scope=detail&id=priv')).status,404);
});
test('whole playlist actions assemble 50+50+3 tracks and preserve order',async()=>{
 const f=setup(),progress=[];
 assert.equal((await f.read('scope=server')).items.find(p=>p.id==='list').preview.length,9);
 const result=await collectPlaylist('detail','list',()=>true,n=>progress.push(n),f.read);
 assert.deepEqual(progress,[50,100,103]);
 assert.deepEqual(result.items.map(t=>t.id),Array.from({length:103},(_,i)=>'s'+(i+1)));
});
test('cursor rejects changing catalogue, account and policy, stale action stops',async()=>{
 const f=setup(),first=await collectionPage('detail','list',0,'',f.read);
 const next='scope=detail&id=list&offset=50&token='+first.token;
 f.ctx.revision='two';assert.equal((await f.request(next)).status,409);
 f.ctx.revision='one';f.ctx.session={role:'user',user_id:'a'};assert.equal((await f.request(next)).status,409);
 f.ctx.session=null;f.policy.rules=[{kind:'artist',key_artist:'local artist',hide_search:1}];
 assert.equal((await f.request(next)).status,409);
 const hidden=await f.read('scope=detail&id=list');
 assert.equal(hidden.items.length,0);assert.equal(hidden.unavailable,50);
 let active=true;await assert.rejects(collectPlaylist('detail','list',()=>active,()=>{active=false;},f.read),/Cancelled/);
});
test('resolve duplicate survivors, report missing and preserve disabled rows',async()=>{
 const f=setup();f.db.exec("DELETE FROM tracks WHERE id IN ('s1','s2');INSERT INTO deleted_duplicate_routes VALUES('s1','s3')");
 f.policy.rules=[{kind:'artist',key_artist:'local artist',hide_search:0}];
 const data=await f.read('scope=detail&id=list');
 assert.equal(data.items[0].id,'s3');assert.equal(data.items[0].delisted,true);assert.equal(data.unavailable,1);
 await assert.rejects(resolveSavedQueue(['s1'],f.read));
});
test('queue preserves sequence, repeats and sizes, fails closed on missing or changed data',async()=>{
 const f=setup(),ids=Array.from({length:133},(_,i)=>'s'+(i%90+1)),sizes=[];
 const result=await resolveSavedQueue(ids,async params=>{sizes.push(params.getAll('ref').length);return f.read(params);});
 assert.deepEqual(sizes,[50,50,33]);assert.deepEqual(result.items.map(t=>t.id),ids);
 await assert.rejects(resolveSavedQueue(['missing'],f.read));
 await assert.rejects(resolveSavedQueue(ids,async params=>{const data=await f.read(params);f.ctx.revision='other';return data;}));
});
test('eligible HIVE playlists, owner-scoped references, primary placement and health loss',async()=>{
 const f=setup(),ref='peer:'+'a'.repeat(64);
 f.peer('p');f.shard('p',0,[track('z')]);f.migrate();await indexHiveShard(f.DB);
 f.db.prepare("INSERT INTO peer_catalogue_chunks VALUES('p','playlists',0,?)").run(JSON.stringify([{id:'r',name:'Peer',tracks:['z','missing']}]));
 f.db.prepare("INSERT INTO peer_track_refs VALUES(?,'https://p.example','z')").run(ref);
 f.db.prepare("INSERT INTO user_playlist_tracks VALUES('priv',?,2)").run(ref);
 const card=(await f.read('scope=peer')).items[0];assert.equal(card.preview[0].remote_id,'z');
 const detail='scope=detail&id='+encodeURIComponent(card.id);
 assert.equal((await f.read(detail)).unavailable,1);
 assert.deepEqual((await f.read('scope=resolve&ref='+ref)).items,[null]);
 f.ctx.session={role:'user',user_id:'a'};
 assert.equal((await f.read('scope=resolve&ref='+ref)).items[0].id,ref);
 f.db.exec("INSERT INTO settings VALUES('primary_peer_id','p')");
 assert.equal((await f.read('scope=peer')).items.length,0);
 assert.deepEqual(new Set((await f.read('scope=server')).items.map(p=>p.id)),new Set(['list','pub',card.id]));
 f.db.exec("UPDATE peers SET last_error='timeout'");
 assert.equal((await f.request(detail)).status,404);
});
test('invalid bounds and ambiguous parameters rejected',async()=>{
 const f=setup();
 for(const q of ['scope=mine&scope=server','scope=server&offset=-1','scope=detail','scope=users&id=priv','scope=resolve&ref=__proto__','scope=resolve'+'&ref=s1'.repeat(51)])
  assert.equal((await f.request(q)).status,400,q);
});
test('Worker routes deny disabled, legacy and guest-private access, serve public pages',async()=>{
 const worker=(await import('../src/index.js')).default;
 const f=setup();
 f.db.exec("INSERT INTO settings VALUES('wasp_schema_version','15.3')");
 const env={DB:f.DB,MUSIC:{},WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_PROGRESSIVE_BROWSE:'1',WASP_V19_FAST_HOME:'1'};
 const get=(q='scope=users')=>worker.fetch(new Request('https://local/api/v19/collection?'+q),env,{});
 assert.equal((await get()).status,404);
 env.WASP_V19_COLLECTIONS='1';
 const response=await get();
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).items.map(p=>p.id),['pub']);
 assert.equal((await get('scope=mine&id=priv')).status,404);
 env.WASP_V19_FORCE_LEGACY='1';
 assert.equal((await get()).status,404);
});
