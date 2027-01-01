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
 const peer=(id,url='https://'+id+'.example',health=Date.now())=>db.prepare('INSERT INTO peers(id,url,name,last_ok,last_error) VALUES(?,?,?,?,NULL)').run(id,url,id,health);
 const shard=(id,n,rows)=>db.prepare("INSERT INTO peer_catalogue_chunks VALUES(?,'tracks',?,?) ON CONFLICT(peer_id,kind,shard) DO UPDATE SET body=excluded.body WHERE body<>excluded.body").run(id,n,JSON.stringify(rows));
 const local=(id,title='Song Local')=>db.prepare('INSERT INTO tracks VALUES(?,?,?,?,?,1,180,0,1)').run(id,title,'Local Artist','["Local Artist"]','Album');
 const migrate=()=>db.exec(sql('scripts/v19_2_1_hive_index.sql'));
 return {db,DB,ctx,policy,peer,shard,local,migrate};
}
const track=(id,title='Song Peer',artist='Peer Artist')=>({id,title,artist,album:'Record',artists:[artist],duration:180});
import {radioResponse} from '../src/v19-radio.mjs';
const call=(f,args,policy=f.policy)=>radioResponse(new URL('https://local/api/v19/radio?'+new URLSearchParams(args)),f.DB,{policy,top:async()=>[{name:'Song Local',artist:'Local Artist'}]});
function ready(){
 const f=fixture();f.local('song');f.peer('p');f.migrate();
 f.db.exec(`CREATE TABLE artist_info(name PRIMARY KEY,genres,wtitle);
 INSERT INTO artist_info VALUES('Local Artist','["Classic Rock"]','A'),('Peer Artist','["Classic Rock"]','B');
 CREATE TABLE telemetry_track_metadata(track_id TEXT PRIMARY KEY,release_year,genre);
 INSERT INTO telemetry_track_metadata VALUES('song',1981,'Jazz; Fusion');
 CREATE TABLE hive_file_album_years(artist,album,year,PRIMARY KEY(artist,album));
 CREATE TABLE hive_metadata(artist,title,album,field,value,PRIMARY KEY(artist,title,album,field));
 INSERT INTO hive_file_album_years VALUES('peer artist','record',1950);`);
 return f;
}
test('Radio modes, seed order, credits, cached HIVE, deduplication and health',async()=>{
 const f=ready();f.shard('p',0,[track('z')]);await indexHiveShard(f.DB);
 const get=async args=>{const r=await call(f,args);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);return (await r.json()).items;};
 assert.deepEqual(await get({mode:'genres'}),['Classic Rock','Fusion','Jazz']);
 assert.deepEqual((await get({mode:'artist',artist:'Local Artist'})).map(t=>t.id),['song','https://p.example|z']);
 assert.equal((await get({mode:'decade',decade:'pre'}))[0].remote_id,'z');
 assert.equal((await get({mode:'decade',decade:1980}))[0].id,'song');
 assert.equal((await get({mode:'genre',genres:'["Fusion"]'})).length,1);
 assert.equal((await get({mode:'genre',genres:'["Classic Rock"]'})).length,2);
 assert.equal((await get({mode:'top'}))[0].id,'song');
 assert.equal((await get({mode:'random',count:1})).length,1);
 f.db.exec("UPDATE peers SET last_error='down'");
 assert.deepEqual((await get({mode:'random'})).map(t=>t.id),['song']);
});
test('Radio validation, delist and feature switch',async()=>{
 const f=ready();
 for(const args of [{mode:'random',count:101},{mode:'random',count:0},{mode:'genre',genres:'x'},{mode:'decade',decade:'xxx'},{mode:'artist'},{mode:'top',url:'x'}])
  assert.equal((await call(f,args)).status,400);
 const hidden=await call(f,{mode:'random'},{rules:[{kind:'artist',key_artist:'local artist',artist:'Local Artist',hide_search:1}]});
 assert.equal((await hidden.json()).items.length,0);
 assert.equal(v19Configuration({WASP_V19_RADIO:'1'}).features.radio.enabled,false);
});
