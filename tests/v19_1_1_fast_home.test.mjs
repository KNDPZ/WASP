import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {v19Configuration} from '../src/v19-performance.js';
import worker from '../src/index.js';
import {V19_INDEX_SQL} from '../src/v19-indexes.js';
import {v19CatalogueResponse} from '../src/v19-catalogue.js';
import {canStartFastHome,fastQueueIds,normalizeFastTracks,fastJSON} from '../public/v19-fast-home.mjs';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1'};
const capability={resources:{fastHome:true,bootstrap:true,resolve:true,search:true}};
const valid=v19Configuration(env);
function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,duration REAL,plays INTEGER,created_at INTEGER);
  CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
  CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT);
  CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
  const stmt=db.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
  for(let i=0;i<70;i++)stmt.run('song-'+i,'Song '+i,'Artist '+(i%5),null,'Album '+(i%10),i%10,180,i,i);
  const ins=db.prepare('INSERT INTO playlists VALUES(?,?,?,?)');ins.run('list-one','Summer',1,0);
  const sql=[];const handle={prepare(query){sql.push(query);const p=db.prepare(query);let bindings=[];const o={bind(...args){bindings=args;return o;},all:async()=>({results:p.all(...bindings)}),first:async()=>p.get(...bindings)};return o;}};
  let policy={rules:[]};
  async function request(path){const r=await v19CatalogueResponse(new URL('https://example.test/api/v19/'+path),handle,{readPolicy:async()=>policy,revision:async()=>'rev1',searchEnabled:false});return {status:r.status,body:await r.json()};}
  return {db,handle,sql,request,setPolicy:p=>{policy=p;}};
}
test('server kill switch wins over fast mode flag',()=>{
  assert.equal(v19Configuration().features.fastHome.enabled,false);
  assert.equal(v19Configuration({...env,WASP_V19_FORCE_LEGACY:'1'}).features.fastHome.enabled,false);
  assert.equal(v19Configuration({...env,WASP_V19_QUERY_APIS:'0'}).features.fastHome.enabled,false);
  assert.equal(v19Configuration({...env,WASP_V19_SEARCH_APIS:'0'}).features.fastHome.enabled,false);
  assert.equal(v19Configuration(env).features.fastHome.enabled,true);
});
test('client will never select fast path without server permission and ready indexed search',()=>{
  assert.equal(canStartFastHome(valid,capability),true);
  assert.equal(canStartFastHome(valid,capability,'?wasp_fast=0'),false);
  assert.equal(canStartFastHome({...valid,forceLegacy:true},capability),false);
  assert.equal(canStartFastHome(valid,{resources:{...capability.resources,search:false}}),false);
  assert.equal(canStartFastHome(valid,{resources:{bootstrap:true,search:true}}),false);
  assert.equal(canStartFastHome(valid,{resources:{...capability.resources,fastHome:false}}),false);
  assert.equal(canStartFastHome({},capability),false);
});
test('queue restoration is bounded but never silently truncates the saved queue',()=>{
  assert.deepEqual(fastQueueIds(null),[]);
  assert.deepEqual(fastQueueIds({ids:['a','b','a'],current:'a'}),['a','b']);
  assert.equal(fastQueueIds({ids:Array.from({length:13},(_,i)=>'a'+i),current:'a1'}),null);
  assert.equal(fastQueueIds({ids:['a'],current:'lost'}),null);
});
test('fast tracks validate identities and do not trust bad JSON',()=>{
  assert.throws(()=>normalizeFastTracks({a:1}),/track array/);
  const result=normalizeFastTracks([{id:'1',title:'A',artist:'X'},{id:'1',title:'Dup'},{id:'2',title:'B',artists:['B']},{id:'',title:'none'}]);
  assert.deepEqual(result.map(t=>t.id),['1','2']);
  assert.deepEqual(result[0].artists,['X']);
});
test('bootstrap has bounded metadata with explicit incomplete-catalogue marker',async()=>{
  const f=fixture();const {status,body}=await f.request('bootstrap?limit=12');
  assert.equal(status,200);assert.equal(body.fullCatalogueLoaded,false);
  assert.equal(body.tracks.length,12);assert.equal(body.playlists.length,1);
  assert.ok(!Object.prototype.hasOwnProperty.call(body,'allTracks'));
  assert.ok(f.sql.every(statement=>!/(INSERT|UPDATE|DELETE)\s/i.test(statement)));
});
test('resolve uses a primary key lookup and preserves caller order',async()=>{
  const f=fixture();const out=await f.request('resolve?id=song-2&id=song-65');
  assert.equal(out.status,200);assert.deepEqual(out.body.items.map(i=>i.id),['song-2','song-65']);
  assert.ok(f.sql.some(sql=>/WHERE id IN \(\?,\?\)/.test(sql)));
});
test('resolve validates count, duplicates and unsupported parameters',async()=>{
  const f=fixture();
  for(const url of ['resolve','resolve?id=','resolve?id=song-1&id=song-1','resolve?id=song-1&limit=20','resolve?'+new Array(13).fill('id=song-0').join('&')]){
    assert.equal((await f.request(url)).status,400,url);
  }
});
test('resolve hides delist-hidden tracks and flags visibly delisted tracks',async()=>{
  const f=fixture();f.setPolicy({rules:[{kind:'song',key_artist:'artist 1',key_title:'song 1',hide_search:1},{kind:'song',key_artist:'artist 2',key_title:'song 2',hide_search:0}]});
  const out=await f.request('resolve?id=song-1&id=song-2&id=song-3');assert.equal(out.status,200);
  assert.deepEqual(out.body.items.map(r=>r.id),['song-2','song-3']);assert.equal(out.body.items[0].delisted,true);
});
test('resolve cannot query arbitrary fields or force a table scan',async()=>{
  const f=fixture();const out=await f.request('resolve?sort=foo');assert.equal(out.status,400);
  assert.equal(f.sql.some(s=>/FROM tracks/.test(s)),false);
});
test('client fetch has bounded no-store same-origin requests with fail-closed errors',async()=>{
  const initial=globalThis.fetch;const seen=[];
  globalThis.fetch=async(url,opts)=>{seen.push([url,opts]);return new Response(JSON.stringify({ok:true}),{status:200,headers:{'content-type':'application/json'}});};
  try{assert.deepEqual(await fastJSON('/api/v19/bootstrap',{timeout:1000}),{ok:true});
    assert.equal(seen[0][1].cache,'no-store');assert.equal(seen[0][1].credentials,'same-origin');
    globalThis.fetch=async()=>new Response(JSON.stringify({error:'disabled'}),{status:503});
    await assert.rejects(fastJSON('/api/v19/bootstrap'),/503/);
  }finally{globalThis.fetch=initial;}
});
test('Fast Home never replaces mounted audio or silently switches legacy API globally',()=>{
  const app=source('public/app.js'),html=source('public/index.html');
  assert.match(app,/async function bootStart\(/);assert.match(app,/if\(!\['home','playlists','playlist','artists','recent','artist','album','user','userplaylist','profile','radio'\]\.includes\(entryRoute\.a\)\)return void legacy\('entry-route'\)/);
  assert.match(app,/const queueIds=fastQueueIds\(snapshot\)/);
  assert.match(app,/void bootStart\(\)/);assert.match(app,/async function enableFullLibrary\(/);
  assert.match(app,/await load\(\{background:true\}\)/);
  assert.match(app,/bootstrap\?limit=12/);
  assert.match(html,/<audio id="audio" preload="none"><\/audio>/);
  assert.doesNotMatch(app,/audio\.replaceWith\(/);
});
test('docker, local Worker, release flag and revision are aligned',()=>{
  const docker=source('docker-compose.yml'),sh=source('docker/start.sh'),pkg=JSON.parse(source('package.json'));
  assert.equal(pkg.version,'19.3.1i');assert.equal(pkg.waspVersion,'19.3.1i');
  assert.match(docker,/WASP_V19_FAST_HOME: \$\{WASP_V19_FAST_HOME:-0\}/);
  assert.match(sh,/--var "WASP_V19_FAST_HOME:\$\{WASP_V19_FAST_HOME:-0\}"/);
  assert.match(source('src/v19-performance.js'),/release: '19.3.1i'/);
});

test('Worker entrypoint enforces server-side feature flags and read-only lookup',async()=>{
  const f=fixture();
  f.db.exec(`INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3'),('wasp_live_streams_schema','2'),('catalog_revision','rev-one');
  CREATE TABLE delist_rules(id TEXT PRIMARY KEY,kind TEXT,key_artist TEXT,key_title TEXT,artist TEXT,title TEXT,created_at INTEGER,hide_search INTEGER)`);
  const config={DB:f.handle,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},
    WASP_V19_FORCE_LEGACY:'1',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1'};
  const invoke=path=>worker.fetch(new Request('https://wasp.test'+path),config,{});
  let status=await (await invoke('/api/v19/status')).json();
  assert.equal(status.features.fastHome.enabled,false);
  assert.equal((await invoke('/api/v19/resolve?id=song-1')).status,404);
  config.WASP_V19_FORCE_LEGACY='0';
  status=await (await invoke('/api/v19/status')).json();
  assert.equal(status.features.fastHome.enabled,true);
  const c=await (await invoke('/api/v19/capabilities')).json();
  assert.equal(c.resources.fastHome,false,'fast home refuses an unindexed database');
  f.db.exec(V19_INDEX_SQL.join(';')+';');
  assert.equal((await (await invoke('/api/v19/capabilities')).json()).resources.fastHome,false,'search index is still required');
  f.db.exec(source('migrations/v19_1_0_fts_search.sql'));
  const prepared=await (await invoke('/api/v19/capabilities')).json();
  assert.equal(prepared.resources.fastHome,true,'both staged indexes are ready');
  const initial=await invoke('/api/v19/bootstrap?limit=12');
  assert.equal(initial.status,200);
  assert.equal((await initial.json()).tracks.length,12);
  const result=await invoke('/api/v19/resolve?id=song-1');
  assert.equal(result.status,200);assert.equal((await result.json()).items[0].id,'song-1');
  config.WASP_V19_QUERY_APIS='0';
  assert.equal((await invoke('/api/v19/resolve?id=song-1')).status,404);
});

test('a 100k-track database resolves a small queue without a full-catalogue scan',async()=>{
  const f=fixture();f.db.exec('BEGIN');
  const stmt=f.db.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
  for(let i=0;i<100000;i++)stmt.run('additional-'+i,'Track '+i,'Artist',null,'Album',0,180,i,i);
  f.db.exec('COMMIT');
  const list=Array.from({length:12},(_,i)=>'additional-'+(99999-i));
  const started=performance.now();
  const response=await f.request('resolve?'+list.map(id=>'id='+id).join('&'));
  assert.equal(response.status,200);
  assert.deepEqual(response.body.items.map(t=>t.id),list);
  const plan=f.db.prepare('EXPLAIN QUERY PLAN SELECT id FROM tracks WHERE id IN ('+list.map(()=>'?').join(',')+')').all(...list);
  assert.ok(plan.some(row=>/INDEX sqlite_autoindex_tracks/.test(row.detail)),JSON.stringify(plan));
  assert.ok(performance.now()-started<5000,'local 12-record query exceeded 5 seconds');
});
