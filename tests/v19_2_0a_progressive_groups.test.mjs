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
  const statements=[];
  const DB={prepare(sql){statements.push(sql);const stmt=sqlite.prepare(sql);let values=[];
    const bound={bind(...args){values=args;return bound;},all:async()=>({results:stmt.all(...values)}),first:async()=>stmt.get(...values)};return bound;}};
  let revision='r1';const policy={rules:[]};
  const ctx={readPolicy:async()=>policy,revision:async()=>revision,progressiveBrowseEnabled:true,progressiveGroupsEnabled:true,fastHomeEnabled:true,searchEnabled:true,groupedEnabled:false};
  const get=async(name,query='')=>{const r=await v19CatalogueResponse(new URL('https://wasp.test/api/v19/'+name+(query?'?'+query:'')),DB,ctx);return {status:r.status,body:await r.json()};};
  const add=sqlite.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
  function setup(){
    sqlite.exec(readFileSync(new URL('../scripts/v19_0_2_index_migration.sql',import.meta.url),'utf8'));
    sqlite.exec(readFileSync(new URL('../migrations/v19_1_0_fts_search.sql',import.meta.url),'utf8'));
  }
  return {sqlite,ctx,policy,statements,get,setup,add,revision:x=>revision=x};
}
test('Stage 2 lists fail closed when off, indexes absent, or search marker missing',async()=>{
 const f=fixture();f.add.run('t1','Song','Artist A',null,'Album A',1,150,0,1);
 assert.equal((await f.get('artists')).status,503);
 f.ctx.progressiveBrowseEnabled=false;
 assert.equal((await f.get('artists')).status,404);
 assert.equal((await f.get('albums')).status,404);
 f.ctx.progressiveBrowseEnabled=true;f.setup();
 assert.equal((await f.get('artists')).status,200);
 f.sqlite.prepare("DELETE FROM settings WHERE key='v19_1_0_search_ready'").run();
 assert.equal((await f.get('artists')).status,503);
 assert.equal((await f.get('capabilities')).body.resources.artists,false);
});
test('Stage 2 capability allows groups with GROUP_APIS=0 and requires all readiness gates',async()=>{
 const f=fixture();f.add.run('t1','Song','Artist A',null,'Album A',1,150,0,1);f.setup();
 const cap=(await f.get('capabilities')).body;
 assert.equal(cap.resources.artists,true);assert.equal(cap.resources.albums,true);
 assert.equal(cap.grouping.enabled,false);assert.equal(cap.resources.progressiveBrowse,true);
 f.ctx.progressiveGroupsEnabled=false;
 assert.equal((await f.get('capabilities')).body.resources.artists,false);
 assert.equal((await f.get('artists')).status,404);
 f.ctx.progressiveGroupsEnabled=true;
 f.ctx.fastHomeEnabled=false;
 assert.equal((await f.get('capabilities')).body.resources.artists,false);
 f.ctx.fastHomeEnabled=true;f.ctx.searchEnabled=false;
 assert.equal((await f.get('albums')).status,404);
 assert.equal((await f.get('capabilities')).body.resources.albums,false);
});
test('25-row keyset pagination has no duplicate local artists/albums and invalidates revision',async()=>{
 const f=fixture();
 for(let i=0;i<75;i++)f.add.run('t'+i,'Song '+i,'Artist '+String(i).padStart(3,'0'),null,'Album '+i,1,150,0,i);
 f.setup();
 for(const kind of ['artists','albums']){
  const first=(await f.get(kind,'limit=25')).body;
  const second=(await f.get(kind,'limit=25&cursor='+encodeURIComponent(first.nextCursor))).body;
  assert.equal(first.items.length,25);assert.equal(second.items.length,25);
  assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,50);
  assert.equal((await f.get(kind,'limit=999')).status,400);
  assert.ok(f.statements.some(sql=>/GROUP BY/i.test(sql)&&/LIMIT \?/i.test(sql)));
  f.revision('r2');assert.equal((await f.get(kind,'limit=25&cursor='+encodeURIComponent(first.nextCursor))).status,409);
  f.revision('r1');
 }
});
test('hidden artists and albums are excluded from progressive grids',async()=>{
 const f=fixture();
 f.add.run('t1','Secret Song','Secret',null,'Hidden Album',1,150,0,1);
 f.add.run('t2','Public Song','Public',null,'Visible Album',1,150,0,2);
 f.setup();f.policy.rules.push({kind:'artist',key_artist:'secret',key_title:'',hide_search:1});
 for(const kind of ['artists','albums']){
  const r=await f.get(kind);assert.equal(r.status,200);
  assert.doesNotMatch(JSON.stringify(r.body),/Secret|Hidden Album/);
  assert.equal(r.body.items.length,1);
 }
});
test('Stage 2 browser opt-in keeps rich detail on legacy fallback when Stage 3 is disabled',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/renderProgressiveLocalGroups\(parse\(\)\)/);
 assert.match(app,/renderFastLocalGroups\('artists'\)/);
 assert.match(app,/renderFastLocalGroups\('albums'\)/);
 assert.match(app,/a==='recent'&&route\.arg==='albums'/);
 assert.match(app,/void enableFullLibrary\(\)/);
 assert.match(app,/\['home','playlists','playlist','artists','recent','artist','album','user','userplaylist','profile','radio'\]/);
 assert.match(app,/Progressive .*Artists/);
 assert.match(app,/renderProgressiveServerPlaylists/);
 assert.equal(v19Configuration({}).features.progressiveBrowse.enabled,false);
 assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1',WASP_V19_PROGRESSIVE_BROWSE:'1'}).features.progressiveGroups.enabled,false);
 assert.match(readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8'),/WASP_V19_PROGRESSIVE_GROUPS: \$\{WASP_V19_PROGRESSIVE_GROUPS:-0\}/);
 assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1',WASP_V19_PROGRESSIVE_BROWSE:'1'}).release,'19.3.1i');
});
