import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {indexHiveShard,projectHiveShard} from '../src/v19-hive.js';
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
 const get=async(q='q=Song&limit=25')=>{const r=await v19CatalogueResponse(new URL('https://wasp.example/api/v19/hive-search?'+q),DB,ctx);return {status:r.status,body:await r.json()};};
 const local=(id,title='Song Local')=>db.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,1,180,0,1)').run(id,title,'Local Artist','["Local Artist"]','Album');
 const migrate=()=>db.exec(sql('scripts/v19_2_1_hive_index.sql'));
 return {db,DB,ctx,policy,peer,shard,get,local,migrate};
}
const track=(id,title='Song Peer',artist='Peer Artist')=>({id,title,artist,album:'Record',artists:[artist],duration:180});
test('default off and global rollback, missing schema fails closed',async()=>{
 const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1'};
 assert.equal(v19Configuration(env).features.hiveSearch.enabled,false);
 assert.equal(v19Configuration({...env,WASP_V19_HIVE_SEARCH:'1'}).features.hiveSearch.enabled,true);
 assert.equal(v19Configuration({...env,WASP_V19_HIVE_SEARCH:'1',WASP_V19_FORCE_LEGACY:'1'}).features.hiveSearch.enabled,false);
 const f=fixture();assert.equal((await f.get()).status,503);f.ctx.hiveEnabled=false;assert.equal((await f.get()).status,404);
});
test('backfill, unchanged shard, update, removal and source-specific deduplication',async()=>{
 const f=fixture();f.local('a');f.peer('a');f.peer('b');
 f.shard('a',0,[track('same'),track('a2')]);f.shard('a',1,[track('same')]);f.shard('b',0,[track('same')]);f.migrate();
 assert.equal((await f.get()).body.indexedPeers,0);
 for(let i=0;i<3;i++)await indexHiveShard(f.DB);
 const r=await f.get();assert.equal(r.status,200);assert.equal(r.body.indexedPeers,2);
 assert.equal(r.body.items.length,4);assert.equal(new Set(r.body.items.map(x=>x.id)).size,4);
 assert.ok(r.body.items.some(x=>x.id==='https://a.example|same'));assert.ok(r.body.items.some(x=>x.id==='https://b.example|same'));
 f.shard('a',0,[track('same'),track('a2')]);assert.equal((await indexHiveShard(f.DB)).indexed,0);
 f.shard('a',0,[track('replacement')]);assert.equal((await f.get()).body.indexedPeers,1);await indexHiveShard(f.DB);
 assert.ok((await f.get()).body.items.some(x=>x.remote_id==='replacement'));
 f.db.exec("DELETE FROM peer_catalogue_chunks WHERE peer_id='a'");
 assert.equal((await f.get()).body.indexedPeers,1);
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM v19_hive_tracks WHERE peer_id='a'").get().n,0);
});
test('community authorization, offline and old health, policy hidden and visible-blocked',async()=>{
 const f=fixture();f.peer('offline');f.peer('old',undefined,Date.now()-90000000);f.peer('live');f.db.exec("UPDATE peers SET last_error='offline' WHERE id='offline'");
 f.db.prepare('INSERT INTO user_published_peers VALUES(?,?,?,?,NULL,?)').run('c','https://c.example','Community',Date.now(),'user');
 f.db.exec("INSERT INTO user_peer_permissions VALUES('user',1)");
 for(const p of ['offline','old','live','c'])f.shard(p,0,[track('hidden','Song Hidden','Hidden'),track('blocked','Song Block','Blocked'),track('ok')]);
 f.migrate();for(let i=0;i<5;i++)await indexHiveShard(f.DB);
 f.policy.rules=[{kind:'artist',key_artist:'hidden',key_title:'',hide_search:1},{kind:'artist',key_artist:'blocked',key_title:'',hide_search:0}];
 const r=await f.get();assert.equal(r.body.indexedPeers,2);assert.ok(r.body.items.every(t=>t.remote_id!=='hidden'));assert.ok(r.body.items.filter(t=>t.remote_id==='blocked').every(t=>t.delisted));
 f.db.exec("UPDATE user_peer_permissions SET enabled=0 WHERE user_id='user'");
 assert.equal((await f.get()).body.indexedPeers,1);
});
test('bounded pages and cursor invalidation on changes, invalid arguments and Unicode',async()=>{
 const f=fixture();f.peer('a');for(let i=0;i<80;i++)f.local('l'+i);
 f.shard('a',0,Array.from({length:1400},(_,i)=>track('p'+i,'Song Café '+i)));f.migrate();await indexHiveShard(f.DB);
 const all=[];let q='q=Song&limit=25',cursor;
 for(let i=0;i<4;i++){const r=await f.get(q+(cursor?'&cursor='+cursor:''));assert.equal(r.status,200);assert.ok(r.body.items.length<=25);all.push(...r.body.items.map(x=>x.id));cursor=r.body.nextCursor;assert.ok(cursor);}
 assert.equal(new Set(all).size,all.length);assert.ok((await f.get('q=Caf%C3%A9')).body.items.length);
 assert.equal((await f.get('q=Song&limit=51')).status,400);assert.equal((await f.get('q=Song&q=Other')).status,400);
 assert.equal((await f.get('q=Other&limit=25&cursor='+cursor)).status,409);
 f.shard('a',0,[track('updated')]);assert.equal((await f.get(q+'&cursor='+cursor)).status,409);
});
test('untrusted metadata cannot inject routes or private payloads',()=>{
 const rows=projectHiveShard(JSON.stringify([{...track('a'),origin:'https://evil.example'},track('bad|id'),{...track('b'),private:'secret',cover_url:'https://evil.example'},{...track('c'),delisted:true}]));
 assert.deepEqual(rows.map(x=>x.id),['b']);assert.equal(rows[0].private,undefined);assert.equal(rows[0].cover_url,undefined);
});
test('100k combined tracks, 1.4k+ peer tracks, bounded search with no network',async()=>{
 const f=fixture();f.peer('a');f.peer('b');
 f.db.exec('BEGIN');for(let i=0;i<94000;i++)f.local('local'+i);f.db.exec('COMMIT');
 for(const p of ['a','b'])for(let shard=0;shard<3;shard++)f.shard(p,shard,Array.from({length:1000},(_,i)=>track('s'+(shard*1000+i))));
 f.migrate();for(let i=0;i<6;i++)await indexHiveShard(f.DB);
 const original=globalThis.fetch;globalThis.fetch=()=>{throw Error('Network forbidden');};
 try{const start=performance.now(),r=await f.get('q=Song&limit=50');assert.equal(r.status,200);assert.equal(r.body.items.length,50);assert.equal(r.body.indexedPeers,2);console.log('100k combined synthetic first page ms:',Math.round(performance.now()-start));}
 finally{globalThis.fetch=original;}
});
test('old source snapshot cannot become ready if updated during index batch',async()=>{
 const f=fixture();f.peer('a');f.shard('a',0,[track('old')]);f.migrate();
 const batch=f.DB.batch.bind(f.DB);
 f.DB.batch=async xs=>{f.shard('a',0,[track('new')]);return batch(xs);};
 await indexHiveShard(f.DB);assert.equal((await f.get()).body.indexedPeers,0);
 f.DB.batch=batch;await indexHiveShard(f.DB);
 assert.deepEqual((await f.get()).body.items.map(t=>t.remote_id),['new']);
});
