import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {v19SearchPage,inspectV19Search,v19SearchTerms} from '../src/v19-search.js';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {v19Configuration} from '../src/v19-performance.js';
import worker from '../src/index.js';

const migration=readFileSync(new URL('../migrations/v19_1_0_fts_search.sql',import.meta.url),'utf8');
const src=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
function fixture(){
  const sql=new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
     CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
     CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
     CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT);`);
  const statements=[];
  const DB={prepare(sqlText){statements.push(sqlText);let bound=[];const prepared=sql.prepare(sqlText);
    const q={bind(...args){bound=args;return q;},all:async()=>({results:prepared.all(...bound)}),first:async()=>prepared.get(...bound),
      run:async()=>prepared.run(...bound)};return q;}};
  const insert=sql.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
  function track(i,more={}){const t={id:'id'+i,title:'Track '+i,artist:'Artist',artists:null,album:'Album',track_no:0,duration:190,plays:0,created_at:i,...more};
    insert.run(t.id,t.title,t.artist,t.artists,t.album,t.track_no,t.duration,t.plays,t.created_at);return t;}
  const policy={rules:[]};let revision='rev-one';
  const context={readPolicy:async()=>policy,revision:async()=>revision,searchEnabled:true};
  async function get(query){const response=await v19CatalogueResponse(new URL('https://wasp.example/api/v19/'+query),DB,context);
    return {status:response.status,body:await response.json(),headers:response.headers};}
  return {sql,DB,statements,track,policy,context,get,revision:v=>{revision=v;},migrate:()=>sql.exec(migration)};
}

test('search is disabled by default; existing APIs and browser loader remain unchanged',async()=>{
  const f=fixture();f.track(1,{title:'Chasing Cars'});
  f.context.searchEnabled=false;
  const disabled=await f.get('search?q=chasing');assert.equal(disabled.status,404);
  assert.equal(f.statements.length,0,'disabled API must perform no D1 reads');
  assert.equal(v19Configuration().features.indexedSearch.enabled,false);
  assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1'}).features.indexedSearch.enabled,true);
  assert.match(src('src/index.js'),/v19FeatureEnabled\(env,'SEARCH_APIS',\['SEARCH_APIS'\]\)/);
  assert.match(src('docker/start.sh'),/WASP_V19_SEARCH_APIS:\$\{WASP_V19_SEARCH_APIS:-0\}/);
  assert.match(src('docker-compose.yml'),/WASP_V19_SEARCH_APIS: \$\{WASP_V19_SEARCH_APIS:-0\}/);
  assert.match(src('public/app.js'),/\/api\/tracks/);
  assert.match(src('public/app.js'),/fastHomeActive/);
  assert.match(src('public/app.js'),/\/api\/v19\/search/);
  assert.equal(v19Configuration().features.fastHome.enabled,false);
});

test('FTS5 migration is explicitly separate and missing or partial installation fails closed',async()=>{
 const f=fixture();f.track(1,{title:'Chasing Cars'});
 let out=await f.get('search?q=chasing');assert.equal(out.status,503);
 f.sql.exec(`CREATE VIRTUAL TABLE v19_track_search USING fts5(title,artist,album,content='tracks',content_rowid='rowid')`);
 assert.equal((await f.get('search?q=chasing')).status,503);
 f.sql.exec('DROP TABLE v19_track_search');f.migrate();
 assert.equal((await inspectV19Search(f.DB)).ready,true);
 assert.equal((await f.get('search?q=chasing')).status,200);
 f.sql.prepare('DELETE FROM settings WHERE key=?').run('v19_1_0_search_ready');
 assert.equal((await f.get('search?q=chasing')).status,503);
});

test('FTS5 search matches title, artist and album terms with relevant ordering',async()=>{
 const f=fixture();f.track(1,{title:'Numb',artist:'Linkin Park',album:'Meteora'});
 f.track(2,{title:'In the End',artist:'Linkin Park',album:'Hybrid Theory'});
 f.track(3,{title:'Linkin Park Story',artist:'Other',album:'Documentaries'});
 f.track(4,{title:'Runaway',artist:'Somebody Else',album:'Linkin Park Mix'});
 f.migrate();
 const a=await f.get('search?q=linkin%20park');assert.equal(a.status,200);
 assert.equal(a.body.resource,'search');assert.equal(a.body.items.length,4);
 assert.equal(a.body.items[0].title,'Linkin Park Story','title should rank first');
 assert.equal(a.body.items.at(-1).title,'Runaway','album matches should rank last');
 assert.deepEqual((await f.get('search?q=numb')).body.items.map(x=>x.title),['Numb']);
 assert.deepEqual((await f.get('search?q=hybrid')).body.items.map(x=>x.title),['In the End']);
});

test('delist privacy, marked delists and current policy invalidates search cursors',async()=>{
 const f=fixture();for(let i=0;i<8;i++)f.track(i,{title:'Echo '+i,artist:i>=5?'Secret':'Public'});
 f.policy.rules.push({kind:'artist',key_artist:'secret',hide_search:1});
 f.migrate();
 const r=await f.get('search?q=echo&limit=2');assert.equal(r.status,200);
 assert.ok(r.body.items.every(x=>x.artist==='Public'));
 assert.ok(r.body.hasMore);
 assert.equal(r.body.items.length,0,'hidden rows can occupy first page');
 assert.ok(r.body.nextCursor);
 let cursor=r.body.nextCursor;let visible=false;
 for(let i=0;i<5;i++){
   const page=await f.get('search?q=echo&limit=2&cursor='+cursor);assert.equal(page.status,200);
   if(page.body.items.some(t=>t.artist==='Public'))visible=true;
   if(!page.body.nextCursor)break;cursor=page.body.nextCursor;
 }
 assert.equal(visible,true);
 f.policy.rules[0].hide_search=0;
 const changed=await f.get('search?q=echo&limit=2&cursor='+r.body.nextCursor);assert.equal(changed.status,409);
 f.policy.rules.push({kind:'artist',key_artist:'secret',hide_search:0});
 const delisted=await f.get('search?q=echo&limit=5');assert.equal(delisted.status,200);
 assert.ok(delisted.body.items.some(t=>t.artist==='Secret'&&t.delisted===true));
});

test('bounded cursor pages never duplicate results; changed query/revision invalidates cursor',async()=>{
 const f=fixture();for(let i=0;i<60;i++)f.track(i,{title:'Summer '+i,artist:'Popular'});f.migrate();
 const a=await f.get('search?q=summer&limit=17');assert.equal(a.status,200);assert.equal(a.body.items.length,17);assert.ok(a.body.nextCursor);
 const b=await f.get('search?q=summer&limit=17&cursor='+a.body.nextCursor);assert.equal(b.status,200);
 assert.equal(new Set([...a.body.items,...b.body.items].map(x=>x.id)).size,34);
 assert.equal((await f.get('search?q=popular&limit=17&cursor='+a.body.nextCursor)).status,409);
 f.revision('new-revision');assert.equal((await f.get('search?q=summer&limit=17&cursor='+a.body.nextCursor)).status,409);
});

test('strict validation, no FTS syntax injection, no wildcard-only queries',async()=>{
 const f=fixture();f.track(1,{title:'Cat'});f.migrate();
 for(const q of ['','a','a'.repeat(120),'*','%','a b','a '.repeat(10)]){
   const res=await f.get('search?q='+encodeURIComponent(q));assert.equal(res.status,400,q);
 }
 for(const q of ['limit=999&q=cat','q=cat&offset=1','q=cat&sort=rank','q=cat&filter=x',
  'q=cat&cursor=no===']){assert.equal((await f.get('search?'+q)).status,400,q);}
 assert.equal(v19SearchTerms('linkin park'),'"linkin"* AND "park"*');
 const safe=await f.get('search?q='+encodeURIComponent('cat OR DROP TABLE tracks'));
 assert.equal(safe.status,200);assert.ok(f.sql.prepare('SELECT COUNT(*) AS n FROM tracks').get().n===1);
});

test('FTS index tracks metadata edits, insertions and deletions after migration',async()=>{
 const f=fixture();f.track(1,{title:'Numb',artist:'Linkin Park'});f.migrate();
 assert.equal((await f.get('search?q=numb')).body.items.length,1);
 f.sql.prepare('UPDATE tracks SET title=? WHERE id=?').run('Somewhere I Belong','id1');
 assert.equal((await f.get('search?q=numb')).body.items.length,0);
 assert.equal((await f.get('search?q=somewhere')).body.items.length,1);
 f.track(2,{title:'New Recording'});assert.equal((await f.get('search?q=recording')).body.items.length,1);
 f.sql.prepare('DELETE FROM tracks WHERE id=?').run('id2');assert.equal((await f.get('search?q=recording')).body.items.length,0);
});

test('Worker gate respects all three flags and returns no searches before migration',async()=>{
 const f=fixture();f.sql.exec(`INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3');
  INSERT INTO settings(key,value) VALUES('wasp_live_streams_schema','2');
  INSERT INTO settings(key,value) VALUES('catalog_revision','rev-one');`);
 f.track(1,{title:'Numb'});
 const env={DB:f.DB,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},
  WASP_V19_FORCE_LEGACY:'1',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1'};
 const call=async()=>worker.fetch(new Request('https://wasp.example/api/v19/search?q=numb'),env,{});
 assert.equal((await call()).status,404);
 env.WASP_V19_FORCE_LEGACY='0';env.WASP_V19_SEARCH_APIS='0';assert.equal((await call()).status,404);
 env.WASP_V19_SEARCH_APIS='1';assert.equal((await call()).status,503);
 f.migrate();const success=await call();assert.equal(success.status,200);
 assert.equal((await success.json()).items[0].title,'Numb');
});

test('query plans rely on FTS virtual index rather than full music-table scan',async()=>{
 const f=fixture();f.track(1,{title:'Hallelujah',artist:'Jeff Buckley'});f.migrate();
 const plan=f.sql.prepare(`EXPLAIN QUERY PLAN SELECT t.id FROM v19_track_search JOIN tracks t ON t.rowid=v19_track_search.rowid
  WHERE v19_track_search MATCH ? ORDER BY bm25(v19_track_search,10,4,1.5),t.id DESC LIMIT ? OFFSET ?`)
  .all('"hallelujah"*',20,0);
 assert.ok(plan.some(row=>/VIRTUAL TABLE INDEX/.test(row.detail)),JSON.stringify(plan));
 assert.ok(plan.some(row=>/INTEGER PRIMARY KEY/.test(row.detail)),JSON.stringify(plan));
});
