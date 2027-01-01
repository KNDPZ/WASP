import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {v19Configuration,v19FeatureEnabled} from '../src/v19-performance.js';

function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
 CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
 CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT,added_at INTEGER);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
 CREATE INDEX idx_playlist_tracks_pid ON playlist_tracks(playlist_id);`);
 const reads=[];
 const DB={prepare(sql){reads.push(sql);const statement=sqlite.prepare(sql);let bound=[];
   const wrapper={bind(...args){bound=args;return wrapper;},all:async()=>({results:statement.all(...bound)}),first:async()=>statement.get(...bound),run:async()=>({meta:statement.run(...bound)})};return wrapper;
 }};
 const policy={rules:[]};let revision='revA';
 const context={readPolicy:async()=>policy,revision:async()=>revision,fastHomeEnabled:true,searchEnabled:true,progressiveBrowseEnabled:true};
 const get=async(kind,params='')=>{
   const response=await v19CatalogueResponse(new URL('https://test.example/api/v19/'+kind+(params?'?'+params:'')),DB,context);
   return {status:response.status,body:await response.json(),headers:response.headers};
 };
 const tr=sqlite.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
 const pl=sqlite.prepare('INSERT INTO playlists VALUES(?,?,?,?)');
 const add=sqlite.prepare('INSERT INTO playlist_tracks VALUES(?,?,?)');
 return {sqlite,reads,policy,context,get,tr,pl,add,setRevision:r=>revision=r};
}
function populate(f,n=110){
 f.pl.run('pl-local','Favourite local songs',1000,4);
 for(let i=0;i<n;i++){
   const id='track-'+String(i).padStart(3,'0');f.tr.run(id,'Track '+i,'Artist A',null,'Album',i,190,0,1000-i);
   f.add.run('pl-local',id,1000+i);
 }
}
test('progressive feature requires explicit opt-in and does not alter existing v19 flags',()=>{
 const base={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1'};
 assert.equal(v19Configuration(base).features.progressiveBrowse.enabled,false);
 assert.equal(v19Configuration({...base,WASP_V19_PROGRESSIVE_BROWSE:'1'}).features.progressiveBrowse.enabled,true);
 assert.equal(v19FeatureEnabled({...base,WASP_V19_PROGRESSIVE_BROWSE:'1'},'PROGRESSIVE_BROWSE',['PROGRESSIVE_BROWSE']),true);
 assert.equal(v19Configuration({...base,WASP_V19_PROGRESSIVE_BROWSE:'1',WASP_V19_FORCE_LEGACY:'1'}).features.progressiveBrowse.enabled,false);
 const compose=readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8');
 const docker=readFileSync(new URL('../docker/start.sh',import.meta.url),'utf8');
 assert.match(compose,/WASP_V19_PROGRESSIVE_BROWSE: \$\{WASP_V19_PROGRESSIVE_BROWSE:-0\}/);
 assert.match(docker,/WASP_V19_PROGRESSIVE_BROWSE:\$\{WASP_V19_PROGRESSIVE_BROWSE:-0\}/);
});
test('playlist-track endpoint is disabled by default and rejects invalid input',async()=>{
 const f=fixture();populate(f,10);
 f.context.progressiveBrowseEnabled=false;
 assert.equal((await f.get('playlist-tracks','id=pl-local')).status,404);
 f.context.progressiveBrowseEnabled=true;
 for(const query of ['','id=', 'id=pl-local&foo=bad','id=pl-local&limit=999','id=pl-local&cursor=garbage','id=missing']){
   const actual=await f.get('playlist-tracks',query);
   assert.ok([400,404].includes(actual.status),query+': '+actual.status);
 }
});
test('local playlist tracks page in order, cursor without duplication, no full catalogue read',async()=>{
 const f=fixture();populate(f,123);
 const seen=[];let cursor=null,first=null;
 for(let i=0;i<5;i++){
   const qs=new URLSearchParams({id:'pl-local',limit:'50'});if(cursor)qs.set('cursor',cursor);
   const r=await f.get('playlist-tracks',qs.toString());assert.equal(r.status,200);
   if(!first)first=r.body;
   assert.equal(r.body.requiresLegacy,false);
   assert.equal(r.body.playlist.track_count,123);
   assert.ok(r.body.items.length<=50);
   assert.ok(r.body.items.every(row=>!('link_rowid' in row)&&!('track_id' in row)&&Array.isArray(row.artists)));
   seen.push(...r.body.items.map(row=>row.id));cursor=r.body.nextCursor;
   if(!r.body.hasMore)break;
 }
 assert.equal(seen.length,123);assert.equal(new Set(seen).size,123);
 assert.deepEqual(seen,[...seen].sort());
 assert.ok(f.reads.every(sql=>/\bLIMIT\b/i.test(sql)||/FROM playlists WHERE id=\?/i.test(sql)));
 assert.ok(!f.reads.some(sql=>/\b(?:INSERT|CREATE|DELETE|UPDATE|DROP)\b/i.test(sql)));
});
test('delist hiding, cursor policy invalidation and nonhidden marking',async()=>{
 const f=fixture();populate(f,75);
 f.policy.rules.push({kind:'song',key_artist:'artist a',key_title:'track 0',hide_search:1});
 const first=await f.get('playlist-tracks','id=pl-local&limit=50');
 assert.equal(first.status,200);assert.ok(!first.body.items.some(row=>row.id==='track-000'));
 const cursor=first.body.nextCursor;
 f.policy.rules.push({kind:'song',key_artist:'artist a',key_title:'track 60',hide_search:0});
 assert.equal((await f.get('playlist-tracks','id=pl-local&limit=50&cursor='+encodeURIComponent(cursor))).status,409);
 const next=await f.get('playlist-tracks','id=pl-local&limit=50&cursor='+encodeURIComponent((await f.get('playlist-tracks','id=pl-local&limit=50')).body.nextCursor));
 assert.equal(next.status,200);assert.equal(next.body.items.find(row=>row.id==='track-060')?.delisted,true);
});
test('mixed-origin and missing references fail over without pretending playlist is complete',async()=>{
 const f=fixture();populate(f,60);f.add.run('pl-local','peer:unknown-catalogue-id',1061);
 const r=await f.get('playlist-tracks','id=pl-local&limit=50');
 assert.equal(r.status,200);assert.equal(r.body.requiresLegacy,true);assert.deepEqual(r.body.items,[]);
 assert.equal(r.body.hasMore,false);
});
test('no private user playlist fields or records in server playlist API',async()=>{
 const f=fixture();populate(f,1);
 const r=await f.get('playlists','limit=50');
 assert.equal(r.status,200);assert.equal(r.body.items.length,1);
 assert.deepEqual(Object.keys(r.body.items[0]).sort(),['cover_v','created_at','id','name','track_count'].sort());
});
test('browser routes preserve HIVE fallback; no initial full tracks fetch for progressive server pages',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/renderProgressiveServerPlaylists\(parse\(\)\)/);
 assert.match(app,/fetchFastPlaylistTracks/);
 assert.match(app,/if\(data\?\.requiresLegacy===true\)/);
 assert.match(app,/void enableFullLibrary\(\)/);
 assert.match(app,/\['home','playlists','playlist','artists','recent','artist','album','user','userplaylist','profile','radio'\]/);
 assert.match(app,/fastBrowseAllowed/);
});
