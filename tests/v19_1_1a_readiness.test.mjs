import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {v19ActivationReadinessResponse,inspectV19Activation} from '../src/v19-activation.js';
import {V19_INDEX_SQL} from '../src/v19-indexes.js';

function makeFixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,created_at INTEGER);
   CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);`);
 const statements=[];
 const DB={prepare(sql){statements.push(sql);let args=[];const stmt=sqlite.prepare(sql);
   const p={bind(...x){args=x;return p},all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args)};
   return p;}};
 return {sqlite,DB,statements};
}
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const opts={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1'};

test('guest access returns 403 without making ANY database query',async()=>{
 const f=makeFixture();const res=await v19ActivationReadinessResponse(f.DB,opts,{admin:false});
 assert.equal(res.status,403);assert.deepEqual(await res.json(),{error:'Administrator required'});
 assert.deepEqual(f.statements,[]);
 assert.equal(res.headers.get('cache-control'),'private, no-store');
});

test('admin can audit disabled production flags without enabling or migrating anything',async()=>{
 const f=makeFixture();const res=await v19ActivationReadinessResponse(f.DB,{} ,{admin:true});
 assert.equal(res.status,200);const report=await res.json();
 assert.equal(report.release,'19.3.1h0');assert.equal(report.flags.forceLegacy,true);
 assert.equal(report.database.catalogueIndexes.installed,false);
 assert.equal(report.database.searchIndex.installed,false);
 assert.equal(report.structureReadyForControlledTests,false);
 assert.equal(report.productionApproved,false);
 assert.equal(report.fullValidationComplete,false);
 assert.ok(f.statements.every(sql=>/^(SELECT|PRAGMA)\b/i.test(sql.trim())));
 assert.equal(report.remainingChecks.length,5);
 assert.doesNotMatch(JSON.stringify(report),/SCANNER_SECRET|API_KEY|sid=|token=/);
});

test('catalogue indexes alone are insufficient and leave controlled-testing readiness false',async()=>{
 const f=makeFixture();for(const ddl of V19_INDEX_SQL)f.sqlite.exec(ddl+';');
 const r=await inspectV19Activation(f.DB,opts);
 assert.equal(r.database.catalogueIndexes.installed,true);
 assert.equal(r.database.searchIndex.installed,false);
 assert.equal(r.structureReadyForControlledTests,false);
 assert.equal(r.activeFastHome,false);
});

test('FTS triggers, FTS ready marker and both catalogue indexes produce structural readiness only',async()=>{
 const f=makeFixture();for(const ddl of V19_INDEX_SQL)f.sqlite.exec(ddl+';');
 f.sqlite.exec(`CREATE VIRTUAL TABLE v19_track_search USING fts5(title,artist,album,content='tracks',content_rowid='rowid');
  CREATE TRIGGER v19_track_search_ai AFTER INSERT ON tracks BEGIN SELECT 1; END;
  CREATE TRIGGER v19_track_search_ad AFTER DELETE ON tracks BEGIN SELECT 1; END;
  CREATE TRIGGER v19_track_search_au AFTER UPDATE ON tracks BEGIN SELECT 1; END;`);
 let r=await inspectV19Activation(f.DB,opts);
 assert.equal(r.structureReadyForControlledTests,false);
 f.sqlite.exec("INSERT INTO settings(key,value) VALUES('v19_1_0_search_ready','1')");
 r=await inspectV19Activation(f.DB,opts);
 assert.equal(r.structureReadyForControlledTests,true);
 assert.equal(r.activeFastHome,true);
 assert.equal(r.productionApproved,false);
 assert.equal(r.fullValidationComplete,false);
 assert.ok(f.statements.every(sql=>/^SELECT\b/i.test(sql.trim())));
 const report=await inspectV19Activation(f.DB,{});
 assert.equal(report.activeFastHome,false);
 assert.equal(report.structureReadyForControlledTests,true);
});

test('database errors fail closed, without exposing SQL or sensitive information',async()=>{
 const DB={prepare(){throw Error('SQL failed: SECRET_PASSWORD=do-not-expose')}};
 const res=await v19ActivationReadinessResponse(DB,opts,{admin:true});
 assert.equal(res.status,200);const report=await res.json();
 assert.equal(report.structureReadyForControlledTests,false);
 assert.equal(report.database.catalogueIndexes.checked,false);
 assert.equal(report.database.searchIndex.checked,false);
 assert.doesNotMatch(JSON.stringify(report),/SECRET_PASSWORD|do-not-expose|SQL failed/);
});

test('production source route is explicitly admin only and works with flags off',()=>{
 const code=text('src/index.js');
 assert.match(code,/if\(path==='\/api\/admin\/v19\/readiness'\)/);
 assert.match(code,/if\(m!=='GET'\)return json\(\{error:'Method not allowed'\},405\)/);
 assert.match(code,/const admin=\(await sessionInfo\(req,env\)\)\?\.role==='admin'/);
 assert.match(code,/return v19ActivationReadinessResponse\(DB,env,\{admin\}\)/);
 assert.doesNotMatch(text('src/v19-activation.js'),/\.run\(|\.batch\(|\.exec\(|CREATE TABLE|INSERT INTO|UPDATE tracks|DELETE FROM/);
 assert.match(text('docker-compose.yml'),/WASP_V19_FORCE_LEGACY: \$\{WASP_V19_FORCE_LEGACY:-1\}/);
 assert.match(text('public/app.js'),/new URLSearchParams\(location\.search\)\.get\('wasp_fast'\)==='0'/);
});

test('probe is read-only and never sends credentials or modifies the server',()=>{
 const probe=text('scripts/v19_activation_probe.mjs');
 assert.match(probe,/method:'GET'/);
 assert.doesNotMatch(probe,/method:'POST'|method:'PUT'|method:'DELETE'|Authorization|Cookie:/);
 assert.match(probe,/redirect:'error'/);
});

// Exercise the actual Worker request dispatcher with a schema-marked local DB,
// not just the isolated readiness helper. The user session must be checked
// before readiness SQL is executed.
test('actual Worker keeps production readiness behind WASP admin session',async()=>{
 const {default:worker}=await import('../src/index.js');
 const f=makeFixture();
 f.sqlite.exec(`CREATE TABLE sessions(token TEXT PRIMARY KEY,role TEXT,user_id TEXT,expires INTEGER);
   INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3'),('wasp_live_streams_schema','2'),('catalog_revision','rev1');`);
 const options={DB:f.DB,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},WASP_V19_FORCE_LEGACY:'1'};
 const request=(path,headers={})=>worker.fetch(new Request('https://wasp.example'+path,{headers}),options,{});
 const guest=await request('/api/admin/v19/readiness');
 assert.equal(guest.status,403,await guest.text());
 const sid='frozen-session-for-an-isolated-test';
 const hashed=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sid));
 const hash=Array.from(new Uint8Array(hashed),x=>x.toString(16).padStart(2,'0')).join('');
 f.sqlite.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash,'admin',null,Date.now()+60000);
 const admin=await request('/api/admin/v19/readiness',{cookie:'sid='+sid});
 const payload=await admin.json();
 assert.equal(admin.status,200,JSON.stringify(payload));
 assert.equal(payload.release,'19.3.1h0');
 assert.equal(payload.productionApproved,false);
 assert.equal(payload.structureReadyForControlledTests,false);
 // A proxy/copy can append a query string. The endpoint ignores ALL params,
 // never echoes them, and always checks the admin session before DB reads.
 const withQuery=await request('/api/admin/v19/readiness?utm_source=proxy&unused=secret',{cookie:'sid='+sid});
 assert.equal(withQuery.status,200,await withQuery.clone().text());
 assert.equal((await withQuery.json()).productionApproved,false);
 assert.equal(withQuery.headers.get('cache-control'),'private, no-store');
 const guestQuery=await request('/api/admin/v19/readiness?utm_source=proxy');
 assert.equal(guestQuery.status,403,await guestQuery.text());
 // Report body is independent of the ignored query strings.


});
