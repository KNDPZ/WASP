import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {inspectV19Indexes,V19_INDEX_SQL,compareV19GroupShadow} from '../src/v19-indexes.js';
import {v19Configuration} from '../src/v19-performance.js';

const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
 CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
 CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
 const DB={prepare(query){const stmt=sql.prepare(query);let args=[];const q={bind(...x){args=x;return q;},first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})};return q;}};
 const insert=sql.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
 let policy={rules:[]};
 const context={readPolicy:async()=>policy,revision:async()=>"rev-1",groupedEnabled:false};
 const get=async(resource,params='')=>{
   const r=await v19CatalogueResponse(new URL('https://wasp.example/api/v19/'+resource+(params?'?'+params:'')),DB,context);
   return {status:r.status,body:await r.json()};
 };
 return {sql,DB,insert,context,get,setPolicy:p=>{policy=p;}};
}
function insert(f,i,{artist='Artist '+(i%17),album='Album '+(i%29),title='Song '+i,created_at=100000-i}={}){
 f.insert.run('t'+i,title,artist,null,album,1,180,i,created_at);
}

test('index DDL is explicitly operator-run, additive, idempotent and schema-only',async()=>{
 const f=fixture();insert(f,1);const original=await inspectV19Indexes(f.DB);
 assert.equal(original.ready,false);assert.equal(original.missing.length,2);
 assert.equal((await f.get('artists')).status,404);
 f.context.groupedEnabled=true;
 assert.equal((await f.get('albums')).status,503);
 const migration=text('scripts/v19_0_2_index_migration.sql');
 assert.ok(!/\b(DROP|DELETE|UPDATE|ALTER|INSERT|REPLACE)\b/i.test(migration.replace(/^--.*$/gm,'')));
 for(const ddl of V19_INDEX_SQL)assert.ok(migration.includes(ddl+';'));
 f.sql.exec(migration);f.sql.exec(migration);
 const installed=await inspectV19Indexes(f.DB);assert.equal(installed.ready,true);
 assert.equal((await f.get('artists')).status,200);
 assert.equal((await f.get('albums')).status,200);
 assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks').get().n,1);
});

test('feature flag defaults are fail-closed and never override legacy browser',async()=>{
 const def=v19Configuration({});
 assert.equal(def.forceLegacy,true);assert.equal(def.features.groupedApis.enabled,false);
 assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1'}).features.groupedApis.enabled,false);
 assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'1',WASP_V19_QUERY_APIS:'1',WASP_V19_GROUP_APIS:'1'}).features.groupedApis.enabled,false);
 assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_GROUP_APIS:'1'}).features.groupedApis.enabled,true);
 assert.match(text('docker-compose.yml'),/WASP_V19_GROUP_APIS: \$\{WASP_V19_GROUP_APIS:-0\}/);
 assert.match(text('docker/start.sh'),/WASP_V19_GROUP_APIS:\$\{WASP_V19_GROUP_APIS:-0\}/);
 assert.doesNotMatch(text('src/index.js'),/await\s+.*V19_INDEX_SQL/);
 assert.match(text('public/app.js'),/Promise\.all\(steps\.map/);
});

test('capabilities accurately reflect both explicit gate and physical index readiness',async()=>{
 const f=fixture();
 let cap=await f.get('capabilities');assert.equal(cap.body.grouping.enabled,false);
 f.context.groupedEnabled=true;
 cap=await f.get('capabilities');assert.equal(cap.body.resources.artists,false);
 for(const ddl of V19_INDEX_SQL)f.sql.exec(ddl+';');
 cap=await f.get('capabilities');assert.equal(cap.body.grouping.enabled,true);
 assert.equal(cap.body.resources.artists,true);assert.equal(cap.body.resources.albums,true);
 f.context.groupedEnabled=false;
 cap=await f.get('capabilities');assert.equal(cap.body.grouping.enabled,false);
});

test('artist and album grouped keyset matches independent reference and SQL uses group index',async()=>{
 const f=fixture();f.sql.exec('BEGIN');
 for(let i=0;i<20000;i++)insert(f,i,{artist:'Singer '+(i%193),album:'Album '+(i%437)});
 f.sql.exec('COMMIT');
 for(const ddl of V19_INDEX_SQL)f.sql.exec(ddl+';');
 for(const kind of ['artists','albums']){
   const result=await compareV19GroupShadow(f.DB,{kind,limit:100});
   assert.equal(result.match,true);assert.equal(result.groupsCompared,100);
 }
 const groupPlan=f.sql.prepare(`EXPLAIN QUERY PLAN SELECT MIN(artist) AS artist, LOWER(TRIM(artist)) AS ka,COUNT(*) AS track_count FROM tracks GROUP BY LOWER(TRIM(artist)) ORDER BY ka LIMIT 26`).all();
 assert.ok(groupPlan.some(x=>/idx_v19_tracks_artist_album_group/.test(x.detail)),JSON.stringify(groupPlan));
 const albumPlan=f.sql.prepare(`EXPLAIN QUERY PLAN SELECT MIN(artist) AS artist,MIN(album) AS album,LOWER(TRIM(artist)) AS ka,LOWER(TRIM(album)) AS kb,COUNT(*) AS track_count FROM tracks GROUP BY LOWER(TRIM(artist)),LOWER(TRIM(album)) ORDER BY ka,kb LIMIT 26`).all();
 assert.ok(albumPlan.some(x=>/idx_v19_tracks_artist_album_group/.test(x.detail)),JSON.stringify(albumPlan));
 const pagePlan=f.sql.prepare('EXPLAIN QUERY PLAN SELECT id FROM tracks ORDER BY created_at DESC,id DESC LIMIT 101').all();
 assert.ok(pagePlan.some(x=>/idx_v19_tracks_recent_id/.test(x.detail)),JSON.stringify(pagePlan));
 f.context.groupedEnabled=true;
 const a=await f.get('artists','limit=25');assert.equal(a.status,200);assert.equal(a.body.items.length,25);
 assert.equal(a.body.hasMore,true);assert.ok(a.body.nextCursor);
 const a2=await f.get('artists',`limit=25&cursor=${a.body.nextCursor}`);
 assert.equal(a2.status,200);
 assert.equal(new Set([...a.body.items,...a2.body.items].map(x=>x.id)).size,50);
});

test('delist-hidden groups remain hidden, disabled index routes never reveal titles',async()=>{
 const f=fixture();insert(f,1,{artist:'Secret',album:'Hidden'});insert(f,2,{artist:'Public',album:'Visible'});
 f.setPolicy({rules:[{kind:'artist',key_artist:'secret',hide_search:1}]});
 for(const ddl of V19_INDEX_SQL)f.sql.exec(ddl+';');
 f.context.groupedEnabled=true;
 for(const kind of ['artists','albums']){
  const response=await f.get(kind);assert.equal(response.status,200);
  assert.doesNotMatch(JSON.stringify(response.body),/Secret|Hidden/);
  assert.equal(response.body.items.length,1);
  assert.equal(response.body.items[0].track_count,null);
 }
 f.context.groupedEnabled=false;
 const denied=await f.get('artists');assert.equal(denied.status,404);
 assert.doesNotMatch(JSON.stringify(denied.body),/Secret/);
});

test('actual Worker request gate requires independent group flag and installed indexes',async()=>{
 const f=fixture();
 f.sql.exec(`INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3');
  INSERT INTO settings(key,value) VALUES('wasp_live_streams_schema','2');
  INSERT INTO settings(key,value) VALUES('catalog_revision','revtest');`);
 insert(f,1);
 const env={DB:f.DB,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},
   WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_GROUP_APIS:'0'};
 const url='https://wasp.example/api/v19/artists';
 const request=async()=>worker.fetch(new Request(url),env,{});
 assert.equal((await request()).status,404);
 env.WASP_V19_GROUP_APIS='1';assert.equal((await request()).status,503);
 for(const ddl of V19_INDEX_SQL)f.sql.exec(ddl+';');
 const ready=await request();assert.equal(ready.status,200);
 assert.equal((await ready.json()).items[0].name,'Artist 1');
 env.WASP_V19_FORCE_LEGACY='1';assert.equal((await request()).status,404);
});
