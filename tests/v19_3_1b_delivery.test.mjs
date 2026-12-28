import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,cpSync,mkdtempSync,rmSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import worker from '../src/index.js';
import {frontendResponse} from '../src/frontend.js';
import {files,shell} from '../src/frontend-manifest.js';
import {v19Configuration} from '../src/v19-performance.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url));
const js=Object.keys(files).find(x=>x.includes('/startup.')&&x.endsWith('.js'));
const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_FRONTEND_ASSETS:'1',
 ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname.startsWith('/wasp-static/')?
 read('public'+new URL(req.url).pathname):'original')}};
const request=(p,opts)=>new Request('https://fixture.invalid'+p,opts);
const get=(p,overrides={},opts)=>worker.fetch(request(p,opts),{...env,...overrides},{});
test('default off, force legacy, URL bypass, HEAD, explicit activation',async()=>{
 assert.equal(v19Configuration({}).features.frontendAssets.enabled,false);
 for(const [p,opts] of [['/',{WASP_V19_FRONTEND_ASSETS:'0'}],['/',{WASP_V19_FORCE_LEGACY:'1'}],['/?wasp_assets=0',{}]])
   assert.equal(await (await get(p,opts)).text(),'original');
 const r=await get('/');
 assert.equal(r.headers.get('X-WASP-Frontend'),'bundle');
 assert.match(r.headers.get('cache-control'),/no-store/);
 assert.equal(await r.text(),shell);
 assert.equal(await (await get('/index.html',{},{method:'HEAD'})).text(),'');
});
test('only known byte-matched files get immutable caching',async()=>{
 for(const [path,hash] of Object.entries(files)){
   const response=await get(path+'?x=1');
   assert.equal(response.status,200);
   assert.match(response.headers.get('cache-control'),/immutable/);
   assert.equal(createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex'),hash);
   assert(path.includes(hash.slice(0,24)));
 }
 for(const path of ['/api/me','/audio/1','/site/favicon','/art/artist','/admin','/app.js'])
   assert.equal(frontendResponse(request(path),env),null);
 for(const r of [await get('/wasp-static/fake.js'),await get(js,{ASSETS:{fetch:async()=>new Response('wrong')}}),await get(js,{ASSETS:{fetch:async()=>new Response('x',{status:206})}})]){
   assert.equal(r.status,404);assert.equal(r.headers.get('cache-control'),'no-store');
 }
});
test('startup graph has one early stylesheet, one entry and lazy profile',()=>{
 assert.equal((shell.match(/<script type="module"/g)||[]).length,1);
 assert(shell.indexOf('modulepreload')<shell.indexOf('<body'));
 assert(shell.includes('src="'+js+'"'));
 assert(shell.includes('onerror="waspOriginal()"'));
 const code=String(read('public'+js));
 assert(!/^import /m.test(code));
 assert.match(code,/import\('\/social-profile.mjs/);
 assert.match(code,/import\('\/wasp-static\/navigation\./);
 assert(!code.includes('src="/api/tracks"'));
});
test('network flag remains live across configuration changes',()=>{
 const code=String(read('public'+js));
 const entry=code.split('// v19-network.mjs\n')[1].split('\n})();')[0];
 const network=vm.runInNewContext(entry+'\n})();\n'+entry.match(/^const (\w+)/)[1],{URLSearchParams});
 assert.equal(network.readNetworkFlag(),false);
 network.configureNetwork({features:{networkPolish:{enabled:true}}},'');
 assert.equal(network.readNetworkFlag(),true);
 network.configureNetwork({features:{networkPolish:{enabled:true}}},'?wasp_network=0');
 assert.equal(network.readNetworkFlag(),false);
});
test('rebuild matches checked-in output and dependent module change invalidates URL',()=>{
 const root=mkdtempSync(join(tmpdir(),'wasp-delivery-'));
 try{
   for(const f of ['scripts/build-frontend.mjs','scripts/frontend-media','public','src/frontend-manifest.js'])
     cpSync(new URL('../'+f,import.meta.url),join(root,f),{recursive:true});
   const build=()=>{execFileSync(process.execPath,['scripts/build-frontend.mjs'],{cwd:root});return readFileSync(join(root,'src/frontend-manifest.js'),'utf8')};
   assert.equal(build(),String(read('src/frontend-manifest.js')));
   appendFileSync(join(root,'public/art.js'),'\n// changed\n');
   assert(!build().includes(js));
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('release includes Portainer opt-in and loader and logo derivatives',()=>{
 for(const f of ['.env.example','docker/start.sh','docker-compose.yml'])assert.match(String(read(f)),/WASP_V19_FRONTEND_ASSETS/);
 for(const f of ['wrangler.jsonc','wrangler.local.jsonc'])assert(String(read(f)).includes('"/wasp-static/*"'));
 for(const [key,source] of [['singer','nav-icons/singer.gif'],['logo','wasp-icon.png']]){
   const asset=read('public'+Object.keys(files).find(p=>p.includes('/'+key+'.')));
   assert(asset.length<read('public/'+source).length);
   if(key==='singer')assert.equal(asset.toString('latin1').split('ANMF').length-1,100);
 }
});
