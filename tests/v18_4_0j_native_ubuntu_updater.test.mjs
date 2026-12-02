import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createUpdater,createAgentServer,remoteAllowed,safeSecret} from '../ubuntu/native-update-agent.mjs';
const OLD='a'.repeat(40),NEW='b'.repeat(40),SECRET='C'.repeat(64);
async function fixture({remote='https://github.com/KNDPZ/WASP.git',health=true}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'wasp-native-test-'));
 const releases=path.join(root,'releases');await fs.mkdir(path.join(root,'repo'),{recursive:true});
 await fs.mkdir(path.join(releases,OLD),{recursive:true});
 await fs.symlink(path.join(releases,OLD),path.join(root,'current'));
 const calls=[];
 const runner=async(cmd,args,opts={})=>{
  calls.push([cmd,args,opts]);
  const c=cmd+':'+args.join(' ');
  if(c.includes('remote get-url origin'))return remote;
  if(c.includes('rev-parse HEAD'))return OLD;
  if(c.includes('rev-parse FETCH_HEAD'))return NEW;
  if(c.includes('worktree add')){await fs.mkdir(path.join(releases,NEW),{recursive:true});return '';}
  return '';
 };
 const updater=createUpdater({root,runner,fetchImpl:async()=>({ok:health}),sleep:async()=>{},now:()=>123456});
 return {root,updater,calls,cleanup:()=>fs.rm(root,{recursive:true,force:true})};
}
test('pinned repository rejects untrusted remote',async()=>{
 assert.equal(remoteAllowed('https://github.com/KNDPZ/WASP.git'),true);
 assert.equal(remoteAllowed('https://github.com/attacker/WASP.git'),false);
 assert.equal(remoteAllowed('https://github.com/KNDPZ/WASP.git?malicious'),false);
 const x=await fixture({remote:'https://github.com/attacker/WASP.git'});
 try{assert.equal(await x.updater.run(),false);assert.match(x.updater.state.message,/not KNDPZ/);assert.equal(path.basename(await fs.realpath(path.join(x.root,'current'))),OLD);assert.equal(x.calls.some(([c,a])=>c==='npm'),false);}finally{await x.cleanup();}
});
test('new GitHub main is staged and atomically activated after health check',async()=>{
 const x=await fixture();
 try{assert.equal(await x.updater.run(),true);assert.equal(path.basename(await fs.realpath(path.join(x.root,'current'))),NEW);assert.equal(x.updater.state.phase,'success');assert.equal(x.updater.state.sha,NEW);assert.ok(x.calls.some(([c,a])=>c==='npm'&&a.includes('install')));assert.ok(x.calls.some(([c,a])=>c==='systemctl'&&a[0]==='restart'));}finally{await x.cleanup();}
});
test('failed post-switch health check restores the previous symlink',async()=>{
 const x=await fixture({health:false});
 try{assert.equal(await x.updater.run(),false);assert.equal(path.basename(await fs.realpath(path.join(x.root,'current'))),OLD);assert.match(x.updater.state.message,/rollback was applied/);assert.equal(x.calls.filter(([c])=>c==='systemctl').length,2);}finally{await x.cleanup();}
});
test('local-only API requires independent token and refuses a concurrent update',async()=>{
 const x=await fixture();const server=createAgentServer({secret:SECRET,updater:x.updater});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  let r=await fetch(url+'/status');assert.equal(r.status,403);
  r=await fetch(url+'/status',{headers:{'x-wasp-native-secret':'wrong'}});assert.equal(r.status,403);
  r=await fetch(url+'/status',{headers:{'x-wasp-native-secret':SECRET}});assert.equal(r.status,200);
  assert.equal((await r.json()).supported,true);
  r=await fetch(url+'/apply',{method:'POST',headers:{'x-wasp-native-secret':SECRET}});assert.equal(r.status,202);
  for(let i=0;i<100&&x.updater.state.running;i++)await new Promise(resolve=>setTimeout(resolve,2));
  assert.equal(x.updater.state.phase,'success');
 }finally{server.close();await x.cleanup();}
});
test('native button cannot be enabled by browser alone',async()=>{
 const index=await fs.readFile(new URL('../src/index.js',import.meta.url),'utf8');
 const admin=await fs.readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 assert.match(index,/env\.WASP_RUNTIME!=='ubuntu'\)return json\(\{error:'Native Ubuntu only'\},404\)/);
 assert.match(index,/admin\?\.role!=='admin'/);
 assert.match(index,/origin!==new URL\(req\.url\)\.origin/);
 assert.match(admin,/response\.status===404/);
});
test('constant-time token verification enforces an adequately long secret',()=>{
 assert.equal(safeSecret(SECRET,SECRET),true);
 assert.equal(safeSecret('wrong',SECRET),false);
 assert.equal(safeSecret('short','short'),false);
});

test('native update Worker endpoint is admin-only and gated by runtime and origin',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {default:worker}=await import('../src/index.js');
 const sql=new DatabaseSync(':memory:');
 class Q{constructor(stmt,args=[]){this.stmt=stmt;this.args=args}bind(...a){return new Q(this.stmt,a)}async first(){return sql.prepare(this.stmt).get(...this.args)||null}async all(){return {results:sql.prepare(this.stmt).all(...this.args)}}async run(){return sql.prepare(this.stmt).run(...this.args)}}
 const DB={prepare:s=>new Q(s),batch:async a=>{for(const q of a)await q.run()}};
 const env={DB,ASSETS:{fetch:async()=>new Response('missing',{status:404})},MUSIC:{get:async()=>null,list:async()=>({objects:[]})}};
 const call=async(method,cookie='',extra={})=>{
  const r=await worker.fetch(new Request('https://wasp.test/api/admin/native-update',{method,headers:{...(cookie?{cookie:'sid='+cookie}:{}),...(method==='POST'?{'content-type':'application/json'}:{}),...extra},body:method==='POST'?'{}':undefined}),env,{waitUntil:()=>{}});
  return {status:r.status,data:await r.json()};
 };
 try{
  await worker.fetch(new Request('https://wasp.test/api/me'),env,{waitUntil:()=>{}});
  const cookie='x'.repeat(64),hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cookie))).toString('hex');
  sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,?)').run(hash,Date.now()+600000,'admin',null);
  assert.equal((await call('GET',cookie)).status,404,'Docker/Workers must hide native updater');
  env.WASP_RUNTIME='ubuntu';
  assert.equal((await call('GET')).status,403,'unauthenticated access forbidden');
  assert.equal((await call('GET',cookie)).status,503,'secret must be configured');
  env.WASP_NATIVE_UPDATE_SECRET=SECRET;
  assert.equal((await call('POST',cookie,{'origin':'https://attacker.example'})).status,403,'cross-origin update refused');
  assert.equal((await call('POST',cookie)).status,403,'missing Origin refused');
  // A GET now attempts to contact the private updater; none is running here.
  assert.equal((await call('GET',cookie)).status,503,'offline agent never changes the application');
 }finally{sql.close()}
});
