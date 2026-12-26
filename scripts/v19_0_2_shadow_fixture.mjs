// Offline v19.0.2 reference/index parity audit. Synthetic SQLite only.
// Usage: node scripts/v19_0_2_shadow_fixture.mjs [10000..100000]
import {DatabaseSync} from 'node:sqlite';
import {V19_INDEX_SQL,inspectV19Indexes,compareV19GroupShadow} from '../src/v19-indexes.js';
const count=Number(process.argv[2]||50000);
if(!Number.isSafeInteger(count)||count<10000||count>100000)
  throw new Error('Specify 10000..100000 synthetic tracks');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec('CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,album TEXT,created_at INTEGER)');
const insert=sqlite.prepare('INSERT INTO tracks VALUES(?,?,?,?,?)');
sqlite.exec('BEGIN');
for(let i=0;i<count;i++)insert.run('id'+i,'Song '+i,'Artist '+(i%170),'Album '+(i%600),i%100000);
sqlite.exec('COMMIT');
const DB={prepare(sql){const statement=sqlite.prepare(sql);let args=[];const q={bind(...a){args=a;return q},all:async()=>({results:statement.all(...args)})};return q;}};
for(const sql of V19_INDEX_SQL)sqlite.exec(sql+';');
const indexes=await inspectV19Indexes(DB);
const artists=await compareV19GroupShadow(DB,{kind:'artists',limit:100});
const albums=await compareV19GroupShadow(DB,{kind:'albums',limit:100});
const plan=sqlite.prepare('EXPLAIN QUERY PLAN SELECT LOWER(TRIM(artist)) AS ka, LOWER(TRIM(album)) AS kb, COUNT(*) AS n FROM tracks GROUP BY ka,kb ORDER BY ka,kb LIMIT 26').all();
const used=plan.some(x=>/idx_v19_tracks_artist_album_group/.test(x.detail));
const result={fixtureTracks:count,indexes,artists,albums,usesGroupIndex:used};
console.log(JSON.stringify(result,null,2));
if(!indexes.ready||!artists.match||!albums.match||!used)process.exitCode=1;
sqlite.close();
