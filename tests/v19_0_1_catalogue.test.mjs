import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import {v19CatalogueResponse,v19PageLimit,encodeV19Cursor,decodeV19Cursor,v19Resources} from '../src/v19-catalogue.js';
import {v19Configuration,v19FeatureEnabled} from '../src/v19-performance.js';
import {V19_INDEX_SQL} from '../src/v19-indexes.js';

function createFixture(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,track_no INTEGER,
    duration REAL,plays INTEGER,created_at INTEGER);
    CREATE INDEX idx_track_created ON tracks(created_at DESC);
    CREATE TABLE playlists(id TEXT PRIMARY KEY,name TEXT,created_at INTEGER,cover_v INTEGER);
    CREATE TABLE playlist_tracks(playlist_id TEXT,track_id TEXT,added_at INTEGER);
    CREATE INDEX idx_playlist_track ON playlist_tracks(playlist_id);
    CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
  const queries=[];
  const DB={prepare(sql){queries.push(sql);const statement=sqlite.prepare(sql);let values=[];
    const query={bind(...args){values=args;return query;},
      all:async()=>({results:statement.all(...values)}),
      first:async()=>statement.get(...values),
      run:async()=>{const result=statement.run(...values);return {meta:{changes:Number(result.changes)}};}};
    return query;
  }};
  const insert=sqlite.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,?,?,?,?)');
  const playlist=sqlite.prepare('INSERT INTO playlists VALUES(?,?,?,?)');
  const link=sqlite.prepare('INSERT INTO playlist_tracks VALUES(?,?,?)');
  const policy={rules:[]};let revision='rev1';
  const context={readPolicy:async()=>policy,revision:async()=>revision,groupedEnabled:true};
  for(const stmt of V19_INDEX_SQL)sqlite.exec(stmt+';');
  async function get(resource,params=''){
    const r=await v19CatalogueResponse(new URL('https://wasp.example/api/v19/'+resource+(params?'?'+params:'')),DB,context);
    return {status:r.status,headers:r.headers,body:await r.json()};
  }
  return {sqlite,DB,queries,insert,playlist,link,policy,context,get,setRevision:x=>revision=x};
}
function sample(f,i,overrides={}){const row={id:'t'+String(i).padStart(5,'0'),title:'Song '+i,artist:'Artist '+(i%7),artists:null,album:'Album '+(i%11),track_no:i%20,duration:180,plays:i,created_at:100000-i,...overrides};
  f.insert.run(row.id,row.title,row.artist,row.artists,row.album,row.track_no,row.duration,row.plays,row.created_at);return row;}
const own=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('all endpoints are inert by default; v19 legacy switch wins over explicit opt-in',()=>{
  assert.equal(v19FeatureEnabled({},'QUERY_APIS',['QUERY_APIS']),false);
  assert.equal(v19FeatureEnabled({WASP_V19_QUERY_APIS:'1'},'QUERY_APIS',['QUERY_APIS']),false);
  assert.equal(v19FeatureEnabled({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1'},'QUERY_APIS',['QUERY_APIS']),true);
  assert.equal(v19Configuration().features.queryApis.available,true);
  assert.equal(v19Configuration().features.queryApis.enabled,false);
  assert.equal(v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1'}).features.queryApis.enabled,true);
  assert.match(own('src/index.js'),/v19FeatureEnabled\(env,'QUERY_APIS',\['QUERY_APIS'\]\)/);
  assert.match(own('docker-compose.yml'),/WASP_V19_QUERY_APIS: \$\{WASP_V19_QUERY_APIS:-0\}/);
  assert.match(own('docker/start.sh'),/WASP_V19_QUERY_APIS:\$\{WASP_V19_QUERY_APIS:-0\}/);
});

test('paginated tracks are read-only, have stable keyset ordering and match canonical track identities',async()=>{
  const f=createFixture();for(let i=0;i<15;i++)sample(f,i,{created_at:100});
  const seen=[],cursors=new Set();let cursor=null;
  for(let page=0;page<20;page++){
    const q=new URLSearchParams({limit:'3'});if(cursor)q.set('cursor',cursor);
    const r=await f.get('tracks',q.toString());assert.equal(r.status,200);
    assert.equal(r.headers.get('cache-control'),'private, no-store');
    assert.equal(r.body.items.length,3);seen.push(...r.body.items.map(v=>v.id));
    assert.ok(r.body.items.every(t=>Array.isArray(t.artists)&&t.delisted===false));
    if(!r.body.hasMore){assert.equal(r.body.nextCursor,null);break;}
    assert.ok(r.body.nextCursor&&!cursors.has(r.body.nextCursor));cursors.add(r.body.nextCursor);cursor=r.body.nextCursor;
  }
  assert.equal(seen.length,15);assert.equal(new Set(seen).size,15);
  assert.deepEqual(seen,[...seen].sort().reverse());
  assert.equal(f.queries.some(sql=>/\b(INSERT|UPDATE|DELETE|CREATE|DROP)\b/i.test(sql)),false);
  assert.ok(f.queries.every(sql=>/LIMIT \?/i.test(sql)));
});

test('delist-hidden records are absent; visible delisted records are marked and never playable by implication',async()=>{
  const f=createFixture();sample(f,1,{artist:'Kyla',title:'Hidden'});sample(f,2,{artist:'Kyla',title:'Delisted'});sample(f,3,{artist:'Kyla',title:'Visible'});
  f.policy.rules.push({kind:'song',key_artist:'kyla',key_title:'hidden',hide_search:1});
  f.policy.rules.push({kind:'song',key_artist:'kyla',key_title:'delisted',hide_search:0});
  const r=await f.get('tracks','limit=20');assert.equal(r.status,200);
  assert.deepEqual(r.body.items.map(t=>t.title).sort(),['Delisted','Visible']);
  assert.equal(r.body.items.find(t=>t.title==='Delisted').delisted,true);
  assert.equal(r.body.items.find(t=>t.title==='Visible').delisted,false);
  assert.doesNotMatch(JSON.stringify(r.body),/Hidden/);
  f.policy.rules[0].hide_search=0;
  const newR=await f.get('tracks','limit=20');assert.equal(newR.body.items.length,3);
});

test('fully hidden pages still progress and do not repeatedly return same cursor',async()=>{
  const f=createFixture();for(let i=0;i<9;i++)sample(f,i,{artist:'Secret',title:'S'+i});
  sample(f,9,{artist:'Safe',title:'Public'});
  f.policy.rules.push({kind:'artist',key_artist:'secret',hide_search:1});
  let cursor=null,reachedPublic=false;for(let i=0;i<10;i++){
    const q=new URLSearchParams({limit:'2'});if(cursor)q.set('cursor',cursor);
    const r=await f.get('tracks',q.toString());assert.equal(r.status,200);
    if(r.body.items.some(t=>t.title==='Public')){reachedPublic=true;break;}
    if(!r.body.hasMore)break;
    assert.notEqual(r.body.nextCursor,cursor);cursor=r.body.nextCursor;
  }
  assert.equal(reachedPublic,true);
});

test('cursor invalidates on revision or delist-policy change and malformed input yields 400',async()=>{
  const f=createFixture();for(let i=0;i<10;i++)sample(f,i);
  const first=await f.get('tracks','limit=2');const token=first.body.nextCursor;
  assert.equal((await f.get('tracks','cursor=not-json')).status,400);
  assert.equal((await f.get('tracks','limit=10000')).status,400);
  assert.equal((await f.get('tracks','offset=10')).status,400);
  assert.equal((await f.get('tracks','limit=0')).status,400);
  assert.equal((await f.get('albums','cursor='+token)).status,400);
  f.setRevision('rev2');const changed=await f.get('tracks','cursor='+token);
  assert.equal(changed.status,409);assert.equal(changed.body.reset,true);
  f.setRevision('rev1');f.policy.rules.push({kind:'song',key_artist:'x',key_title:'y',hide_search:1});
  assert.equal((await f.get('tracks','cursor='+token)).status,409);
});

test('server playlist paging does not leak private user playlists or download track arrays',async()=>{
  const f=createFixture();for(let i=0;i<7;i++){
    f.playlist.run('pl'+i,'List '+i,1000-i,i);f.link.run('pl'+i,'t'+i,i);
  }
  let cursor=null,n=0;for(let page=0;page<10;page++){
    const q=new URLSearchParams({limit:'2'});if(cursor)q.set('cursor',cursor);
    const r=await f.get('playlists',q.toString());assert.equal(r.status,200);
    n+=r.body.items.length;
    for(const item of r.body.items){assert.equal(item.track_count,1);assert.equal('tracks' in item,false);assert.equal('user_id' in item,false);}
    if(!r.body.hasMore)break;cursor=r.body.nextCursor;
  }
  assert.equal(n,7);
});

test('artist and album grouping use stable IDs and hide groups with only hidden music',async()=>{
  const f=createFixture();sample(f,1,{artist:'Secret',album:'Private',title:'one'});
  sample(f,2,{artist:'KyLa',album:'Kyla record',title:'other'});
  sample(f,3,{artist:'Kyla',album:'Kyla record',title:'visible'});
  f.policy.rules.push({kind:'artist',key_artist:'secret',hide_search:1});
  for(const kind of ['artists','albums']){
    const r=await f.get(kind,'limit=10');assert.equal(r.status,200);
    assert.equal(r.body.items.length,1);
    assert.doesNotMatch(JSON.stringify(r.body),/Private|Secret/);
    assert.ok(r.body.items[0].id.startsWith(kind==='artists'?'artist:':'album:'));
    assert.equal(r.body.items[0].track_count,null); // don't leak hidden counts
  }
});

test('bootstrap and capabilities are bounded and do not claim that full catalogue/search is ready',async()=>{
  const f=createFixture();for(let i=0;i<100;i++)sample(f,i);
  for(let i=0;i<12;i++)f.playlist.run('pl'+i,'List '+i,1000-i,i);
  const {status,body,headers}=await f.get('bootstrap');assert.equal(status,200);
  assert.ok(body.tracks.length<=12);assert.ok(body.playlists.length<=8);
  assert.equal(body.fullCatalogueLoaded,false);assert.equal(body.searchReady,false);
  assert.equal(headers.get('cache-control'),'private, no-store');
  assert.equal((await f.get('bootstrap','limit=13')).status,400);
  const cap=await f.get('capabilities');assert.equal(cap.body.search.available,true);assert.equal(cap.body.search.enabled,false);
  assert.equal(cap.body.shadow,true);assert.equal(cap.body.pagination,'keyset');
  assert.deepEqual(v19Resources,['bootstrap','tracks','playlists','playlist-tracks','artist-tracks','album-tracks','artists','albums','search','resolve','capabilities']);
});

test('100k-track fixture keeps track page row count bounded and does not require an all-tracks API fetch',async()=>{
  const f=createFixture();f.sqlite.exec('BEGIN');
  for(let i=0;i<100000;i++)sample(f,i);
  f.sqlite.exec('COMMIT');
  const r=await f.get('tracks','limit=100');assert.equal(r.status,200);
  assert.equal(r.body.items.length,100);assert.equal(r.body.hasMore,true);
  assert.ok(f.queries.every(sql=>!(/SELECT\s+\*/i.test(sql))));
  assert.equal(f.queries.filter(sql=>/FROM tracks/i.test(sql)).length,1);
});

test('compatibility contract: legacy endpoint and startup/player path are untouched by new module',()=>{
  const source=own('src/index.js');
  assert.match(source,/if \(path === "\/api\/tracks" && m === "GET"\)/);
  assert.match(source,/if \(path === "\/api\/playlists" && m === "GET"\)/);
  assert.match(source,/if\(path==="\/api\/catalog-version" && m==="GET"\)/);
  assert.match(source,/v19CatalogueResponse\(url,DB,\{readPolicy:readDelists,revision:catalogueVersion,/);
  assert.match(own('public/app.js'),/if\(fastDetailsAllowed && renderProgressiveDetails\(parse\(\)\)\)return/);
  assert.match(own('public/app.js'),/fastHomeActive && parse\(\)\.a!=='home'/);
  assert.ok(!own('src/v19-catalogue.js').includes('MUSIC_SCAN_PATHS'));
  assert.ok(!own('src/v19-catalogue.js').includes('ensureSchema'));
});

test('group pagination does not duplicate case-normalized artist and album identities',async()=>{
  const f=createFixture();
  for(const [i,artist,album] of [[1,'A','First'],[2,'a','FIRST'],[3,'B','Second'],[4,'C','Third'],[5,'D','Fourth']])
    sample(f,i,{artist,album});
  for(const kind of ['artists','albums']){
    let token=null;const ids=[];
    for(let page=0;page<10;page++){
      const query=new URLSearchParams({limit:'1'});if(token)query.set('cursor',token);
      const res=await f.get(kind,query.toString());assert.equal(res.status,200);
      ids.push(...res.body.items.map(x=>x.id));
      if(!res.body.hasMore)break;token=res.body.nextCursor;
    }
    assert.equal(ids.length,4);
    assert.equal(new Set(ids).size,4);
  }
});

test('ambiguous large hidden groups stop safely instead of falsely claiming policy completeness',async()=>{
  const f=createFixture();for(let i=0;i<150;i++)sample(f,i,{artist:'Hidden collection',album:'X',title:'Hidden '+i});
  f.policy.rules.push({kind:'artist',key_artist:'hidden collection',hide_search:1});
  await assert.rejects(()=>f.get('artists','limit=1'),/GROUP_POLICY_UNVERIFIED/);
  await assert.rejects(()=>f.get('albums','limit=1'),/GROUP_POLICY_UNVERIFIED/);
  const r=await f.get('tracks','limit=10');assert.equal(r.status,200);assert.equal(r.body.items.length,0);
});


test('real Worker routing remains fail-closed and GET-only, with isolated SQLite-backed API integration',async()=>{
  const f=createFixture();
  f.sqlite.exec(`INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3');
    INSERT INTO settings(key,value) VALUES('wasp_live_streams_schema','2');
    INSERT INTO settings(key,value) VALUES('catalog_revision','revtest');`);
  sample(f,1,{title:'Ready song',artist:'Verified',album:'Local'});
  const env={DB:f.DB,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},
    WASP_V19_FORCE_LEGACY:'1',WASP_V19_QUERY_APIS:'0'};
  const url='https://wasp.example/api/v19/tracks?limit=2';
  const off=await worker.fetch(new Request(url),env,{});
  assert.equal(off.status,404);
  let state=await worker.fetch(new Request('https://wasp.example/api/v19/status'),env,{});
  assert.equal((await state.json()).features.queryApis.enabled,false);
  env.WASP_V19_QUERY_APIS='1';
  assert.equal((await worker.fetch(new Request(url),env,{})).status,404); // legacy dominates
  env.WASP_V19_FORCE_LEGACY='0';
  state=await worker.fetch(new Request('https://wasp.example/api/v19/status'),env,{});
  assert.equal((await state.json()).features.queryApis.enabled,true);
  const on=await worker.fetch(new Request(url),env,{});
  assert.equal(on.status,200);
  assert.equal(on.headers.get('cache-control'),'private, no-store');
  const data=await on.json();assert.equal(data.items.length,1);
  assert.equal(data.items[0].title,'Ready song');
  const unauthorizedMethod=await worker.fetch(new Request(url,{method:'POST'}),env,{});
  assert.ok([400,403,404,405].includes(unauthorizedMethod.status));
  // Both flags switch off runtime access even though the Worker stays initialized.
  env.WASP_V19_QUERY_APIS='0';
  assert.equal((await worker.fetch(new Request(url),env,{})).status,404);
});
