import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {v19Configuration} from '../src/v19-performance.js';

function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
 CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
 CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT,added_at INTEGER);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
 const reads=[];
 const DB={prepare(sql){reads.push(sql);const stmt=sqlite.prepare(sql);let binds=[];
   const wrapper={bind(...a){binds=a;return wrapper;},all:async()=>({results:stmt.all(...binds)}),first:async()=>stmt.get(...binds)};
   return wrapper;
 }};
 const policy={rules:[]};let revision='rev-1';
 const ctx={readPolicy:async()=>policy,revision:async()=>revision,progressiveBrowseEnabled:true,progressiveGroupsEnabled:true,progressiveDetailsEnabled:true,fastHomeEnabled:true,searchEnabled:true,groupedEnabled:false};
 const get=async(kind,query='')=>{const res=await v19CatalogueResponse(new URL('https://wasp.test/api/v19/'+kind+(query?'?'+query:'')),DB,ctx);return {status:res.status,body:await res.json()};};
 const add=sqlite.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
 const setup=()=>{sqlite.exec(readFileSync(new URL('../scripts/v19_0_2_index_migration.sql',import.meta.url),'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/v19_1_0_fts_search.sql',import.meta.url),'utf8'));};
 return {sqlite,DB,policy,ctx,get,reads,add,setup,setRevision:r=>revision=r};
}
function populate(f,count=72){
 for(let i=0;i<count;i++)f.add.run('s'+String(i).padStart(3,'0'),'Song '+i,'Artist A',null,'Album A',i+1,180,0,5000-i);
 f.add.run('other','Other Song','Artist B',null,'Album B',1,180,0,100);
}
test('Stage 3 flags default OFF independently of already enabled Stage 1/2',()=>{
 const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1',WASP_V19_PROGRESSIVE_BROWSE:'1',WASP_V19_PROGRESSIVE_GROUPS:'1'};
 let cfg=v19Configuration(env);
 assert.equal(cfg.release,'19.3.1h3');assert.equal(cfg.features.progressiveGroups.enabled,true);
 assert.equal(cfg.features.progressiveDetails.available,true);assert.equal(cfg.features.progressiveDetails.enabled,false);
 cfg=v19Configuration({...env,WASP_V19_PROGRESSIVE_DETAILS:'1'});
 assert.equal(cfg.features.progressiveDetails.enabled,true);
 assert.equal(v19Configuration({...env,WASP_V19_PROGRESSIVE_DETAILS:'1',WASP_V19_FORCE_LEGACY:'1'}).features.progressiveDetails.enabled,false);
 for(const setting of ['QUERY_APIS','SEARCH_APIS','FAST_HOME','PROGRESSIVE_BROWSE','PROGRESSIVE_GROUPS']){
  assert.equal(v19Configuration({...env,WASP_V19_PROGRESSIVE_DETAILS:'1',['WASP_V19_'+setting]:'0'}).features.progressiveDetails.enabled,false);
 }
 assert.match(readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8'),/WASP_V19_PROGRESSIVE_DETAILS: \$\{WASP_V19_PROGRESSIVE_DETAILS:-0\}/);
 assert.match(readFileSync(new URL('../docker/start.sh',import.meta.url),'utf8'),/WASP_V19_PROGRESSIVE_DETAILS:\$\{WASP_V19_PROGRESSIVE_DETAILS:-0\}/);
});
test('Details fail closed with missing flags/schema, capabilities reflect prerequisites',async()=>{
 const f=fixture();populate(f,2);
 for(const kind of ['artist-tracks','album-tracks']){
  const q=kind==='artist-tracks'?'artist=Artist+A':'artist=Artist+A&album=Album+A';
  assert.equal((await f.get(kind,q)).status,503);
  f.ctx.progressiveDetailsEnabled=false;
  assert.equal((await f.get(kind,q)).status,404);
  f.ctx.progressiveDetailsEnabled=true;
 }
 f.setup();
 const cap=(await f.get('capabilities')).body;
 assert.equal(cap.resources.progressiveDetails,true);
 assert.equal(cap.resources.artistTracks,true);assert.equal(cap.resources.albumTracks,true);
 assert.equal(cap.grouping.enabled,false);
 f.ctx.progressiveDetailsEnabled=false;
 assert.equal((await f.get('capabilities')).body.resources.progressiveDetails,false);
});
test('Validates artist/album identity parameters, unknown parameters, and oversized pages',async()=>{
 const f=fixture();populate(f);f.setup();
 for(const [kind,q] of [
  ['artist-tracks',''],['artist-tracks','artist='],['artist-tracks','artist=A&artist=B'],
  ['artist-tracks','artist=A&limit=26'],['artist-tracks','artist=A&sort=year'],
  ['artist-tracks','artist=A&cursor=invalid!!'],['album-tracks','artist=A'],
  ['album-tracks','artist=A&album='],['album-tracks','artist=A&album=B&limit=51'],
  ['album-tracks','artist=A&album=B&album=C']]){
    const r=await f.get(kind,q);assert.equal(r.status,400,kind+' '+q);
  }
});
test('Artist pages return 25 per page, newest first, no peer/other-artist records or duplicates',async()=>{
 const f=fixture();populate(f);f.setup();
 const ids=[];let cursor=null;let pages=0;
 do{
  const q=new URLSearchParams({artist:'Artist A',limit:'25'});if(cursor)q.set('cursor',cursor);
  const r=await f.get('artist-tracks',q.toString());assert.equal(r.status,200);
  assert.equal(r.body.localOnly,true);assert.ok(r.body.items.length<=25);
  ids.push(...r.body.items.map(x=>x.id));cursor=r.body.nextCursor;pages++;
 }while(cursor&&pages<5);
 assert.equal(ids.length,72);assert.equal(new Set(ids).size,72);
 assert.equal(ids[0],'s000');assert.equal(ids.at(-1),'s071');assert.equal(pages,3);
 assert.ok(f.reads.some(q=>q.includes('LOWER(TRIM(artist))')&&q.includes('LIMIT ?')));
});
test('Album pages show 50 at a time in stable track-number order',async()=>{
 const f=fixture();populate(f,112);f.setup();
 const ids=[];let cursor=null;
 do{
  const q=new URLSearchParams({artist:'Artist A',album:'Album A',limit:'50'});if(cursor)q.set('cursor',cursor);
  const r=await f.get('album-tracks',q.toString());assert.equal(r.status,200);
  assert.equal(r.body.localOnly,true);
  ids.push(...r.body.items.map(x=>x.id));cursor=r.body.nextCursor;
 }while(cursor);
 assert.equal(ids.length,112);assert.equal(new Set(ids).size,112);
 assert.equal(ids[0],'s000');assert.equal(ids.at(-1),'s111');
});
test('Hidden artist is omitted from both local detail APIs; no SQL mutations occur',async()=>{
 const f=fixture();populate(f,5);f.setup();
 f.policy.rules.push({kind:'artist',key_artist:'artist a',key_title:'',hide_search:1});
 for(const kind of ['artist-tracks','album-tracks']){
  const qs=kind==='artist-tracks'?'artist=Artist+A':'artist=Artist+A&album=Album+A';
  const r=await f.get(kind,qs);assert.equal(r.status,200);assert.equal(r.body.items.length,0);
 }
 const other=await f.get('artist-tracks','artist=Artist+B');assert.equal(other.body.items.length,1);
 assert.ok(!f.reads.some(sql=>/^\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE)\b/i.test(sql)));
});
test('Cursor binds query identity, revision, delist policy; malformed scope fails',async()=>{
 const f=fixture();populate(f,65);f.setup();
 const first=(await f.get('artist-tracks','artist=Artist+A&limit=25')).body;
 const qs='artist=Artist+A&limit=25&cursor='+encodeURIComponent(first.nextCursor);
 assert.equal((await f.get('artist-tracks',qs)).status,200);
 assert.equal((await f.get('artist-tracks','artist=Artist+B&limit=25&cursor='+encodeURIComponent(first.nextCursor))).status,409);
 f.setRevision('rev-2');assert.equal((await f.get('artist-tracks',qs)).status,409);
 f.setRevision('rev-1');f.policy.rules.push({kind:'artist',key_artist:'artist b',key_title:'',hide_search:1});
 assert.equal((await f.get('artist-tracks',qs)).status,409);
});
test('Browser only enters Stage 3 on independent opt-in and retains complete HIVE fallback',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/fastDetailsAllowed=!!\(status\?\.features\?\.progressiveDetails/);
 assert.match(app,/if\(fastDetailsAllowed && renderProgressiveDetails\(parse\(\)\)\)return/);
 assert.match(app,/renderFastRecentSongs\(\)/);
 assert.match(app,/renderFastLocalDetail\('artist-tracks'/);
 assert.match(app,/renderFastLocalDetail\('album-tracks'/);
 assert.match(app,/void enableFullLibrary\(\)/);
 assert.match(app,/This is not the full artist identity merge/);
 assert.match(app,/Soundtracks, other performers/);
});
