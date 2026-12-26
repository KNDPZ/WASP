import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

// Query-bearing requests are a routing concern, not a database concern.
// Run through the real Worker handler, including the existing session lookup.
test('readiness ignores incidental query params but never bypasses admin auth',async()=>{
 const {default:worker}=await import('../src/index.js');
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,artist TEXT,artists TEXT,album TEXT,created_at INTEGER);
  CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
  CREATE TABLE sessions(token TEXT PRIMARY KEY,role TEXT,user_id TEXT,expires INTEGER);
  INSERT INTO settings(key,value) VALUES('wasp_schema_version','15.3'),('wasp_live_streams_schema','2'),('catalog_revision','rev1');`);
 const statements=[];
 const DB={prepare(sql){statements.push(sql);let args=[];const stmt=sqlite.prepare(sql);
  const p={bind(...x){args=x;return p;},all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args)};
  return p;}};
 const env={DB,MUSIC:{get:async()=>null},ASSETS:{fetch:async()=>new Response('shell')},WASP_V19_FORCE_LEGACY:'1'};
 const request=(path,opts={})=>worker.fetch(new Request('https://wasp.example'+path,opts),env,{});
 const url='/api/admin/v19/readiness?utm_source=proxy&debug=1';
 const count=statements.length;
 const guest=await request(url);
 assert.equal(guest.status,403,await guest.text());
 assert.equal(statements.filter(sql=>/sqlite_master/i.test(sql)).length,0, 'guest must not run readiness index checks');
 const sid='test-admin-readiness-query';
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sid))).toString('hex');
 sqlite.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(hash,'admin',null,Date.now()+60000);
 const admin=await request(url,{headers:{cookie:'sid='+sid}});
 assert.equal(admin.status,200,await admin.clone().text());
 const body=await admin.text();
 assert.doesNotMatch(body,/utm_source|debug|proxy/);
 assert.equal(JSON.parse(body).productionApproved,false);
 assert.equal(admin.headers.get('cache-control'),'private, no-store');
 assert.ok(statements.filter(sql=>/sqlite_master/i.test(sql)).every(sql=>/^\s*SELECT\b/i.test(sql)), 'readiness index inspection must be SELECT-only');
 const post=await request(url,{method:'POST'});
 assert.equal(post.status,405);
 sqlite.close();
});

test('route cannot reject arbitrary search parameters before checking the admin session',()=>{
 const code=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 const section=code.slice(code.indexOf("if(path==='/api/admin/v19/readiness')"),code.indexOf('// Optional read-only BioScrapper integration.'));
 assert.ok(section.length>0);
 assert.doesNotMatch(section,/if\s*\(url\.search\)/);
 assert.match(section,/sessionInfo\(req,env\)/);
});
