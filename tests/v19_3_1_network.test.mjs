import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shareSite,configureNetwork,createQueue,localRevision,nextInterval} from '../public/v19-network.mjs';
import {v19Configuration} from '../src/v19-performance.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('network defaults, force legacy and tab rollback',()=>{
 const flags={WASP_V19_NETWORK_POLISH:'1'};
 assert.equal(configureNetwork(v19Configuration(flags),''),false);
 flags.WASP_V19_FORCE_LEGACY='0';
 assert.equal(configureNetwork(v19Configuration({...flags,WASP_V19_NETWORK_POLISH:'0'}),''),false);
 assert.equal(configureNetwork(v19Configuration(flags),''),true);
 assert.equal(configureNetwork(v19Configuration(flags),'?wasp_network=0'),false);
 for(const f of ['docker-compose.yml','docker/start.sh','.env.example'])assert.match(read(f),/WASP_V19_NETWORK_POLISH/);
});
test('site requests coalesce, clone nested data and expire',async()=>{
 let t=0,count=0;
 const read=shareSite(()=>t),load=async()=>({ad:{n:++count}});
 const [a,b]=await Promise.all([read(load),read(load)]);
 a.ad.n=7;assert.equal(b.ad.n,1);assert.equal((await read(load)).ad.n,1);
 t=2600;assert.equal((await read(load)).ad.n,2);
});
test('failed settings retry and superseded requests never replace forced refresh',async()=>{
 const read=shareSite();
 await assert.rejects(read(()=>Promise.reject(Error('network'))));
 let release;
 const old=read(()=>new Promise(r=>release=r));
 assert.equal(await read(()=>2,true),2);
 release(1);assert.equal(await old,1);assert.equal(await read(()=>3),2);
});
test('four concurrent starts, detached nodes skipped and double settlement safe',()=>{
 const callbacks=[],nodes=Array.from({length:15},()=>({isConnected:true}));
 const queue=createQueue(4,(node,done)=>callbacks.push(done));
 nodes.forEach(queue.add);queue.add(nodes[0]);queue.remove(nodes[6]);nodes[5].isConnected=false;
 assert.equal(callbacks.length,4);
 callbacks[0]();callbacks[0]();assert.equal(callbacks.length,5);
 for(const done of callbacks)done();
 assert.equal(callbacks.length,13);assert.deepEqual(queue.stats(),{active:0,waiting:0});
});
test('only local artwork varies by catalogue revision',()=>{
 for(const src of ['/art/album?a=1','/art/artist?name=A','/art/track?id=8']){
  assert.equal(localRevision(src,'a b'),src+'&wasp_rev=a%20b');
  assert.notEqual(localRevision(src,'1'),localRevision(src,'2'));
 }
 for(const src of ['/audio/9','https://peer/art/album?a=1','/art/user-playlist/x','/api/relay?u=a','/art/playlist?id=9&v=1'])assert.equal(localRevision(src,'r'),src);
});
test('polling backs off at idle and recovers immediately on activity',()=>{
 let n=2000;
 for(let i=0;i<12;i++)n=nextInterval(n,'idle');
 assert.equal(n,10000);
 for(let i=0;i<12;i++)n=nextInterval(n,'error');
 assert.equal(n,30000);assert.equal(nextInterval(n,'active'),2000);
});
test('playlist control layer and separate cover link survive fallback',()=>{
 const css=read('public/style.css'),app=read('public/app.js');
 assert.match(css,/\.pltile \.covwrap>\.covlink\{position:relative;z-index:0/);
 assert.match(css,/\.pltile \.covwrap>\.fabcell\{z-index:2;pointer-events:none/);
 assert.match(css,/\.pltile \.covwrap>\.fabcell>\.fab\{pointer-events:auto/);
 assert.match(app,/mosaic\(p\)\}<\/a><span class="fabcell">/);
 assert.match(app,/if\(img.matches\('\.owned-cover-image > img.playlist-cover'\)\)return/);
});
