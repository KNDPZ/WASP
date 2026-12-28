import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {v19Configuration} from '../src/v19-performance.js';
import worker from '../src/index.js';
import {V19_INDEX_SQL} from '../src/v19-indexes.js';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1'};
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
  db.exec(`INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3'),('wasp_live_streams_schema','2'),('catalog_revision','rev-one');
    CREATE TABLE delist_rules(id TEXT PRIMARY KEY,kind TEXT,key_artist TEXT,key_title TEXT,artist TEXT,title TEXT,created_at INTEGER,hide_search INTEGER);
    CREATE TABLE sessions(token TEXT PRIMARY KEY,role TEXT,user_id TEXT,expires INTEGER);`);
  db.exec(V19_INDEX_SQL.join(';')+';');
  db.exec(source('migrations/v19_1_0_fts_search.sql'));
  const config={...env,DB:handle,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},WASP_V19_BROWSER_DELTA_CACHE:'1'};
  const call=(path,headers={})=>worker.fetch(new Request('http://127.0.0.1'+path,{headers}),config,{});
  return {db,config,call};
}
export {fixture};
