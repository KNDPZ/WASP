import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {v19Configuration,v19FeatureEnabled,v19ServerTiming,V19_TIMED_ENDPOINTS} from '../src/v19-performance.js';
import {createStartupPerformance} from '../public/wasp-startup-performance.mjs';

const root=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const worker=root('src/index.js'),app=root('public/app.js'),html=root('public/index.html');
const docker=root('docker-compose.yml'),boot=root('docker/start.sh'),pkg=JSON.parse(root('package.json'));

test('v19.0.2 metadata is consistent and existing routes remain intact',()=>{
  assert.equal(pkg.version,'19.0.2');assert.equal(pkg.waspVersion,'19.0.2');
  assert.match(worker,/const BUILD_VERSION = "19\.0\.2"/);
  assert.match(root('src/mobile-bridge.js'),/const WASP_VERSION = '19\.0\.2'/);
  assert.match(html,/WASP v19\.0\.2 — Catalogue Indexing & Shadow Validation/);
  assert.match(html,/\/app\.js\?v=19\.0\.2/);
  assert.match(root('public/admin.html'),/\/admin\.js\?v=19\.0\.2/);
  assert.match(root('public/telemetry.html'),/\/telemetry-view\.js\?v=19\.0\.2/);
  assert.match(worker,/if \(path === "\/api\/tracks" && m === "GET"\)/);
  assert.match(app,/const results = await Promise\.all\(steps\.map/);
  assert.match(app,/if\(!background\&\&\(t\.fail\|\|!Array\.isArray\(t\.data\)/);
});

test('future experimental routes remain unavailable and legacy is the default',()=>{
  const defaults=v19Configuration();
  assert.equal(defaults.mode,'legacy');assert.equal(defaults.forceLegacy,true);
  assert.equal(defaults.performanceHeaders,false);
  assert.deepEqual(Object.values(defaults.features).map(x=>x.enabled),[false,false,false,false,false,false]);
  assert.equal(v19FeatureEnabled({},'FAST_HOME',['FAST_HOME']),false);
  assert.equal(v19FeatureEnabled({WASP_V19_FORCE_LEGACY:'0',WASP_V19_FAST_HOME:'1'},'FAST_HOME'),false);
  assert.equal(v19FeatureEnabled({WASP_V19_FORCE_LEGACY:'0',WASP_V19_FAST_HOME:'1'},'FAST_HOME',['FAST_HOME']),true);
  const configured=v19Configuration({WASP_V19_FORCE_LEGACY:'0',WASP_V19_FAST_HOME:'1',WASP_V19_PERF_ENABLED:'1',SECRET:'private'});
  assert.equal(configured.forceLegacy,false);assert.equal(configured.performanceHeaders,true);
  assert.equal(configured.features.fastHome.enabled,false);
  assert.doesNotMatch(JSON.stringify(configured),/private|SECRET|WASP_V19_FAST_HOME/);
});

test('server timing remains absent by default, preserving Response identity and body',async()=>{
  const payload='{"tracks":[{"id":"one"}]}';
  const response=new Response(payload,{headers:{'cache-control':'no-store'}});
  assert.equal(v19ServerTiming(response,{pathname:'/api/tracks',env:{},startedAt:10,now:()=>100}),response);
  assert.equal(response.headers.get('server-timing'),null);
  assert.equal(await response.text(),payload);
});

test('enabled server timing is strictly allowlisted and keeps stream, status, headers and content bytes',async()=>{
  assert.equal(V19_TIMED_ENDPOINTS.size,5);
  for(const route of V19_TIMED_ENDPOINTS){
    const response=new Response('test',{status:203,headers:{'Content-Type':'text/plain','X-WASP-Cache':'HIT','Cache-Control':'no-store'}});
    const stamped=v19ServerTiming(response,{pathname:route,env:{WASP_V19_PERF_ENABLED:'1'},startedAt:1.2,now:()=>43.9});
    assert.equal(stamped.status,203);assert.equal(stamped.headers.get('cache-control'),'no-store');
    assert.equal(stamped.headers.get('x-wasp-cache'),'HIT');
    assert.match(stamped.headers.get('server-timing'),/^wasp_backend;dur=42\.7$/);
    assert.equal(await stamped.text(),'test');
  }
  const user=new Response('private');
  assert.equal(v19ServerTiming(user,{pathname:'/api/user',env:{WASP_V19_PERF_ENABLED:'1'},startedAt:1,now:()=>99}),user);
  assert.equal(v19ServerTiming(new Response('ok'),{pathname:'/api/tracks',env:{WASP_V19_PERF_ENABLED:'false'},startedAt:1,now:()=>99}).headers.get('server-timing'),null);
});

test('timing format clamps invalid duration and appends rather than overwrites existing metrics',()=>{
  const response=new Response('x',{headers:{'Server-Timing':'other;dur=21.2'}});
  const next=v19ServerTiming(response,{pathname:'/api/tracks',env:{WASP_V19_PERF_ENABLED:'1'},startedAt:99,now:()=>25});
  assert.equal(next.headers.get('Server-Timing'),'other;dur=21.2, wasp_backend;dur=0.0');
});

test('client timing remains inert by default and creates no network or storage',()=>{
  const perf=createStartupPerformance({now:()=>0});
  perf.startRequest('Songs').headers(200,{get:()=>null});
  perf.startRequest('Songs').finish(true);
  perf.ready();perf.mark('index-start');
  assert.deepEqual(perf.snapshot(),{enabled:false});
  assert.match(perf.report(),/disabled/);
});

test('client timing records bounded stages, parse time and safe backend/cache hints',()=>{
  let clock=1000;
  const perf=createStartupPerformance({enabled:true,now:()=>clock});
  perf.mark('policy-checked');
  const span=perf.startRequest('Songs');clock+=4300;
  span.headers(200,{get:(n)=>({'content-length':'13009','server-timing':'wasp_backend;dur=531.4','x-wasp-cache':'MISS'})[n]||null});
  clock+=15000;span.bodyDone(43_890_000);clock+=400;span.finish(true);
  perf.mark('index-start');clock+=500;perf.mark('index-ready');clock+=100;perf.ready();
  const snap=perf.snapshot();
  assert.equal(snap.readyMs,20300);assert.equal(snap.requests.length,1);
  assert.equal(snap.requests[0].headersMs,4300);
  assert.equal(snap.requests[0].bodyMs,19300);
  assert.equal(snap.requests[0].totalMs,19700);
  assert.equal(snap.requests[0].backendMs,531);
  assert.equal(snap.requests[0].wireBytes,13009);
  assert.equal(snap.requests[0].decodedBytes,43890000);
  assert.match(perf.report(),/parse=400ms/);
  assert.doesNotMatch(perf.report(),/http:\/\/|https:\/\/|\?token=/);
  snap.requests[0].outcome='hack';assert.equal(perf.snapshot().requests[0].outcome,'ok');
});

test('untrusted labels, malformed metrics and excessive events are rejected',()=>{
  let now=0;
  const perf=createStartupPerformance({enabled:true,now:()=>now});
  for(let i=0;i<100;i++){
    const span=perf.startRequest(i%2?'Songs':'https://sensitive.example/?token=abc');
    now+=1;span.headers(777,{get:()=>'-12'});span.finish(false);
  }
  const snap=perf.snapshot();assert.equal(snap.requests.length,8);
  for(const item of snap.requests){assert.equal(item.stage,'Songs');assert.equal(item.status,null);}
  assert.doesNotMatch(perf.report(),/sensitive|token|example/);
});

test('browser timer instruments existing requests and waits for true render readiness',()=>{
  assert.match(app,/window\.__waspV19Perf=createStartupPerformance/);
  assert.match(app,/get\('wasp_perf'\)==='1'/);
  assert.match(app,/perfSpan\?\.headers\(r\.status,r\.headers\)/);
  assert.match(app,/perfSpan\?\.bodyDone\(received\)/);
  assert.match(app,/perfSpan\?\.finish\(r\.ok && j !== undefined\)/);
  assert.match(app,/window\.__waspV19Perf\?\.mark\('index-ready'\)/);
  assert.match(app,/window\.__waspV19Perf\?\.mark\('render-ready'\);window\.__waspV19Perf\?\.ready\(\)/);
  assert.match(html,/window\.__waspV19Perf\?\.enabled/);
  assert.doesNotMatch(app,/navigator\.sendBeacon\(.+waspV19Perf/);
});

test('Docker defaults are fail-closed and do not change any existing mount or scan configuration',()=>{
  assert.match(docker,/WASP_V19_FORCE_LEGACY: \$\{WASP_V19_FORCE_LEGACY:-1\}/);
  assert.match(docker,/WASP_V19_PERF_ENABLED: \$\{WASP_V19_PERF_ENABLED:-0\}/);
  assert.match(boot,/WASP_V19_FORCE_LEGACY:\$\{WASP_V19_FORCE_LEGACY:-1\}/);
  assert.match(boot,/WASP_V19_PERF_ENABLED:\$\{WASP_V19_PERF_ENABLED:-0\}/);
  for(const path of ['/music','/music2','/music3','/music4'])assert.ok(docker.includes(path));
  assert.ok(boot.includes('--persist-to /app/.wrangler/state'));
  assert.match(worker,/if\(url\.pathname==='\/api\/v19\/status' && req\.method==='GET'\)/);
});

test('live Worker /api/version and /api/v19/status need no database or music bindings',async()=>{
  const {default:worker}=await import('../src/index.js');
  const probe=new Proxy({WASP_V19_PERF_ENABLED:'1',WASP_V19_FORCE_LEGACY:'1'}, {
    get(t,k){if(k==='DB'||k==='MUSIC')throw Error('Unexpected database or music access');return t[k];}
  });
  const cfg=await worker.fetch(new Request('https://isolated.example/api/v19/status?token=SECRET'),probe,{});
  assert.equal(cfg.status,200);
  assert.equal(cfg.headers.get('cache-control'),'no-store');
  assert.equal((await cfg.json()).performanceHeaders,true);
  const version=await worker.fetch(new Request('https://isolated.example/api/version'),probe,{});
  assert.equal(version.status,200);
  assert.deepEqual(Object.keys(await version.json()),['version','label','sha']);
});

test('up to 100 parallel stateless status requests require no persistent storage',async()=>{
  const {default:worker}=await import('../src/index.js');
  const requests=Array.from({length:100},()=>worker.fetch(new Request('https://isolated.example/api/v19/status'),{},{}));
  const results=await Promise.all(requests);
  assert.equal(results.filter(r=>r.ok).length,100);
  const bodies=await Promise.all(results.map(x=>x.json()));
  assert.ok(bodies.every(x=>x.mode==='legacy' && !x.performanceHeaders));
});
