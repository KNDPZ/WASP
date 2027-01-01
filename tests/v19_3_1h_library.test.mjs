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
 const peer=(id,url='https://'+id+'.example',health=Date.now())=>db.prepare('INSERT INTO peers(id,url,name,last_ok,last_error) VALUES(?,?,?,?,NULL)').run(id,url,id,health);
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
import {libraryResponse} from '../src/v19-library.mjs';
import vm from 'node:vm';
async function indexed(){
 const f=setup();f.peer('p');f.peer('old','https://old.example',1);
 f.shard('p',0,Array.from({length:39},(_,i)=>track('z'+i,'Love','Artist '+i)));
 f.shard('old',0,[track('no','Private','Old')]);f.migrate();
 await indexHiveShard(f.DB);await indexHiveShard(f.DB);
 f.page=(kind,cursor='',q='')=>libraryResponse(new URL('https://host/?'+new URLSearchParams({kind,q,...(cursor?{cursor}:{})})),f.DB,f.ctx);
 return f;
}
test('Library keyset merges eligible peers with local groups and excludes stale snapshots',async()=>{
 const f=await indexed();
 for(const kind of ['artists','albums','hive']){
  const first=await (await f.page(kind)).json();
  assert.equal(first.items.length,25);assert.equal(first.indexedPeers,1);
  const last=await (await f.page(kind,first.nextCursor)).json();
  assert.equal(last.hasMore,false);
  assert.equal(new Set([...first.items,...last.items].map(x=>x.id)).size,kind==='hive'?39:40);
  assert.equal((await f.page(kind,first.nextCursor,'another')).status,409);
 }
 assert.equal((await (await f.page('artists','','local')).json()).items.length,1);
 assert.equal((await f.page('invalid')).status,400);
});
test('Hidden groups, stale cursor and owner privacy',async()=>{
 const f=await indexed(),first=await (await f.page('artists')).json();
 f.policy.rules.push({kind:'artist',key_artist:'artist 0',hide_search:1});
 assert.equal((await f.page('artists',first.nextCursor)).status,409);
 for(const kind of ['artists','hive']){
  const data=await (await f.page(kind,'','artist 0')).json();assert.deepEqual(data.items,[]);
 }
 assert.equal((await f.request('scope=mine&id=priv')).status,404);
 f.ctx.session={role:'user',user_id:'a'};
 assert.equal((await f.read('scope=mine&id=priv')).items[0].id,'s2');
});
test('Server streams ordered playlist pages and stops on cancellation',async()=>{
 const f=setup(),sizes=[];
 const data=await collectPlaylist('detail','list',()=>true,()=>{},f.read,page=>sizes.push(page.items.length));
 assert.deepEqual(sizes,[50,50,3]);assert.equal(data.items.length,103);
 let active=true;
 await assert.rejects(collectPlaylist('detail','list',()=>active,()=>{},f.read,()=>{active=false;}),/Cancelled/);
});
function player(){
 const f=setup(),src=sql('public/app.js'),seen=[];
 const c={accountEpoch:1,localDelists:{},collectionAction:0,queue:[],playlistScope:null,startup:{add(){}},$:()=>null,
  collectPlaylist:(s,id,a,p,r,on)=>collectPlaylist(s,id,a,p,f.read,on),
  availableRows:async rows=>rows,delistHidden:()=>false,delistReason:()=>false,saveCollectionRows(){},
  renderQueue(){},rememberPlaybackQueue(){},popup(...args){seen.push(args);},
  startQueue(ids,id){c.queue=[...ids];c.collectionAction++;seen.push([id,ids.length]);}};
 vm.runInNewContext(src.slice(src.indexOf('async function playOnDemand'),src.indexOf('async function runCollection')),c);
 return {c,seen};
}
test('Empty browser plays page one before completion and respects a later chosen song',async()=>{
 for(const [song,n] of [[null,50],['s68',100]]){
  const {c,seen}=player();await c.playOnDemand('detail','list',song);
  assert.deepEqual(seen,[[song||'s1',n]]);assert.equal(c.queue.length,103);
 }
});
test('Switching account or playback intent invalidates old reads',async()=>{
 for(const field of ['accountEpoch','collectionAction']){
  const {c,seen}=player();const pending=c.playOnDemand('detail','list');c[field]++;await pending;
  assert.deepEqual(seen,[]);
 }
});
test('Playlist title search covers unseen pages and respects visibility',async()=>{
 const f=setup();
 for(let i=0;i<20;i++)f.db.prepare("INSERT INTO playlists VALUES(?,?,?,0)").run('p'+i,'Other',i+10);
 assert.equal((await f.request('scope=server&q=Server')).status,400);
 f.ctx.instant=true;
 assert.equal((await f.read('scope=server&q=Server')).items[0].id,'list');
 assert.deepEqual((await f.read('scope=users&q=Private')).items,[]);
});
test('Disconnected peers leave playable local items intact',async()=>{
 const src=sql('public/app.js'),c={fastJSON:async()=>{throw Error('offline');}};
 vm.runInNewContext(src.slice(src.indexOf('async function availableRows'),src.indexOf('async function registerCollectionSources')),c);
 const rows=await c.availableRows([{id:'a'},{id:'b',origin:'https://peer.example'}]);
 assert.deepEqual(rows,[{id:'a'}]);
});
