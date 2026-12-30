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
import {richResponse} from '../src/v19-rich.mjs';
const call=(f,query,rev='1')=>richResponse(new URL('https://example.test/api/v19/rich-detail?'+query),f.DB,{policy:f.policy,revision:rev,hive:true});
test('rich detail off by default, dependency and emergency rollback',()=>{
 const env={WASP_V19_FORCE_LEGACY:'0'};
 for(const k of ['QUERY_APIS','SEARCH_APIS','FAST_HOME','PROGRESSIVE_BROWSE','PROGRESSIVE_GROUPS','PROGRESSIVE_DETAILS','RICH_DETAILS'])env['WASP_V19_'+k]='1';
 assert.equal(v19Configuration(env).features.richDetails.enabled,true);
 for(const k of Object.keys(env)){const cfg={...env};delete cfg[k];assert.equal(v19Configuration(cfg).features.richDetails.enabled,false);}
});
test('secondary credit, approved alias, soundtrack and unrelated generic titles',async()=>{
 const f=fixture();f.local('one');f.local('two');f.local('three');f.local('four');
 f.db.exec(`UPDATE tracks SET artists='["Lead","Guest"]', artist='Lead' WHERE id IN ('one','three');
 UPDATE tracks SET album='Greatest Hits' WHERE id IN ('three','four');
 INSERT INTO settings VALUES('pollen_merge_enabled','1'),('pollen_merge_groups','[{"master_artist_id":"a","master_name":"Name","wasp_aliases":["Guest"]}]');`);
 const res=await call(f,'artist=Name');
 assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.deepEqual((await res.json()).items.map(t=>t.id),['one','three','two']);
 assert.equal((await (await call(f,'artist=Guest')).json()).master,'Name');
 assert.equal((await (await call(f,'artist=Lead&album=Album')).json()).items.length,2);
});
test('paging is stable, rejects stale revision and changed delists',async()=>{
 const f=fixture();for(let i=0;i<105;i++)f.local('s'+i);
 const first=await (await call(f,'artist=Local+Artist')).json();
 assert.equal(first.items.length,100);assert.equal(first.next,100);
 const q='artist=Local+Artist&offset=100&token='+first.token;
 const second=await (await call(f,q)).json();assert.equal(second.items.length,5);
 assert.equal(new Set([...first.items,...second.items].map(t=>t.id)).size,105);
 assert.equal((await call(f,q,'2')).status,409);
 f.policy.rules=[{kind:'artist',key_artist:'local artist',hide_search:1}];
 assert.equal((await call(f,q)).status,409);
 assert.equal((await (await call(f,'artist=Local+Artist')).json()).items.length,0);
});
test('peer source identity, local ID collision, offline withdrawal and hidden artists',async()=>{
 const f=fixture();f.local('song');f.peer('p');f.shard('p',0,[track('song','Peer','Local Artist')]);f.migrate();
 const read=async()=> (await (await call(f,'artist=Local+Artist')).json()).items.map(t=>t.id);
 assert.deepEqual(await read(),['song']);await indexHiveShard(f.DB);
 assert.deepEqual(await read(),['https://p.example|song','song']);
 f.policy.rules=[{kind:'artist',key_artist:'local artist',hide_search:1}];assert.deepEqual(await read(),[]);
 f.policy.rules=[];f.db.exec("UPDATE peers SET last_error='timeout'");assert.deepEqual(await read(),['song']);
});
test('invalid artist, offset or repeated parameters rejected',async()=>{
 const f=fixture();
 for(const q of ['','artist=','artist=Test&album=','artist=x&offset=-1','artist=x&offset=5000','artist=x&artist=y','artist=x&url=https://elsewhere'])assert.equal((await call(f,q)).status,400);
});
test('page uses existing release years and peer listens without needing new tables',async()=>{
 const f=fixture();f.local('l');f.peer('p');f.shard('p',0,[track('r','Peer','Local Artist')]);f.migrate();await indexHiveShard(f.DB);
 f.db.exec("CREATE TABLE telemetry_track_metadata(track_id TEXT PRIMARY KEY,release_year INTEGER);INSERT INTO telemetry_track_metadata VALUES('l',1997);CREATE TABLE peer_listens(origin,remote_id,plays);INSERT INTO peer_listens VALUES('https://p.example','r',8)");
 const data=await (await call(f,'artist=Local+Artist')).json();
 assert.equal(data.items.find(t=>t.id==='l').release_year,1997);
 assert.equal(data.items.find(t=>t.origin).plays,8);
});
