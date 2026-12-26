// Local offline FTS5 query-plan/size fixture; NEVER contacts production D1.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const n=Number(process.argv[2]||100000);
if(!Number.isSafeInteger(n)||n<1000||n>150000)throw new RangeError('Fixture size must be 1k..150k');
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT NOT NULL,artist TEXT NOT NULL,album TEXT NOT NULL);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
const insert=db.prepare('INSERT INTO tracks VALUES(?,?,?,?)');
const started=performance.now();
db.exec('BEGIN');for(let i=0;i<n;i++)insert.run('id'+i,'Song '+i+(i%100===0?' Midnight':''),'Artist '+i%1000,'Album '+i%300);db.exec('COMMIT');
const ingestMs=performance.now()-started;
const migration=readFileSync(new URL('../migrations/v19_1_0_fts_search.sql',import.meta.url),'utf8');
const indexStarted=performance.now();db.exec(migration);const indexMs=performance.now()-indexStarted;
const sql=`SELECT t.id,t.title FROM v19_track_search JOIN tracks t ON t.rowid=v19_track_search.rowid WHERE v19_track_search MATCH ? ORDER BY bm25(v19_track_search,10,4,1.5), t.id DESC LIMIT ? OFFSET ?`;
const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all('"midnight"*',26,0);
assert.ok(plan.some(row=>/VIRTUAL TABLE INDEX/.test(row.detail)),JSON.stringify(plan));
assert.ok(plan.some(row=>/INTEGER PRIMARY KEY/.test(row.detail)),JSON.stringify(plan));
const search=db.prepare(sql);const times=[];for(let i=0;i<25;i++){
 const start=performance.now();const rows=search.all('"midnight"*',26,i*2);
 assert.ok(rows.length<=26);times.push(performance.now()-start);
}
times.sort((a,b)=>a-b);
const indexMatches=db.prepare("SELECT COUNT(*) AS n FROM v19_track_search WHERE v19_track_search MATCH ?").get('"midnight"*').n;
assert.equal(indexMatches,Math.ceil(n/100));
const t=db.prepare('SELECT value FROM settings WHERE key=?').get('v19_1_0_search_ready');assert.equal(t.value,'1');
console.log(JSON.stringify({fixture:'isolated SQLite FTS5',tracks:n,bulkInsertMs:+ingestMs.toFixed(1),indexBackfillMs:+indexMs.toFixed(1),matches:indexMatches,
 p50SearchMs:+times[Math.floor(times.length*.5)].toFixed(2),p95SearchMs:+times[Math.floor(times.length*.95)].toFixed(2),queryPlan:plan.map(x=>x.detail)},null,2));
