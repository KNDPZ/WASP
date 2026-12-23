import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));

function traceEnvironment(){
  const nodes=new Map();
  const make=(name)=>({tagName:name,children:[],textContent:'',hidden:true,
    appendChild(node){this.children.push(node);},
    append(...items){this.children.push(...items);},
    addEventListener(){},
    remove(){},
    set firstElementChild(value){},
    get childElementCount(){return this.children.length;},
    get firstElementChild(){return this.children[0];}
  });
  for(const id of ['bootEvents','bootRetry','bootState','bootElapsed','bootPending','bootCopy'])nodes.set(id,make('DIV'));
  const ctx={
    window:{__waspAppStarted:false,addEventListener(){}},
    document:{readyState:'loading',getElementById:id=>nodes.get(id),addEventListener(){},createElement:make},
    location:{href:'http://localhost/'},URL,Date,setTimeout(){},setInterval(){},navigator:{},console
  };
  const source=html.match(/<script>\s*(\/\/ WASP boot trace:[\s\S]*?)<\/script>/)?.[1];
  assert.ok(source,'inline early diagnostics exists');
  vm.runInNewContext(source,ctx,{timeout:2000});
  return {trace:ctx.window.__waspBoot,nodes,ctx};
}

test('v18.10.5aa version, live boot log and copy/retry UI are part of the main HTML',()=>{
  assert.equal(pkg.version,'18.10.5a');
  assert.equal(pkg.waspVersion,pkg.version);
  assert.match(html,/id="bootEvents"/);
  assert.match(html,/id="bootElapsed"/);
  assert.match(html,/id="bootCopy"/);
  assert.match(html,/id="bootRetry"[^>]+hidden/);
  assert.match(html,/id="bootPending"/);
  assert.match(html,/\/app\.js\?v=18\.10\.5/);
});

test('boot trace records actual stage lifecycles with elapsed time, and exposes failure',()=>{
  const {trace,nodes,ctx}=traceEnvironment();
  trace.status('Songs','GET /api/tracks');
  trace.status('Songs','HTTP 200 · decoding JSON');
  trace.end('Songs','OK','123 entries');
  trace.status('Playlists','GET /api/playlists');
  trace.error('Playlists','HTTP 503');
  const report=trace.report();
  assert.match(report,/START Songs — GET \/api\/tracks/);
  assert.match(report,/INFO\s+Songs — HTTP 200/);
  assert.match(report,/OK\s+Songs — 123 entries/);
  assert.match(report,/ERROR\s+Playlists — HTTP 503/);
  assert.equal(nodes.get('bootRetry').hidden,false);
  assert.match(nodes.get('bootState').textContent,/STARTUP BLOCKED/);
  ctx.window.__waspAppStarted=true;
  assert.match(trace.report(),/App script started: true/);
});

test('loading gate does not reveal the unfinished music page after a timer',()=>{
  assert.doesNotMatch(js,/showStartupShellWhileCatalogueLoads/);
  assert.doesNotMatch(js,/catalogueLoadingShell/);
  assert.match(js,/if\(loadingCatalogue && !initialCatalogueFinished\)return;/);
  assert.match(js,/window\.__waspBoot\?\.ready\(\);hideBoot\(\)/);
  assert.match(js,/window\.__waspBoot\?\.error\('Initial catalogue',loadError\)/);
  assert.match(js,/if\(!background&&\(t\.fail\|\|!Array\.isArray\(t\.data\)\|\|p\.fail/);
});

test('critical request diagnostics include HTTP headers and bounded optional reads',()=>{
  assert.match(js,/onPhase\('HTTP '\+r\.status/);
  assert.match(js,/window\.__waspBoot\?\.status\(label,'GET '\+url\)/);
  assert.match(js,/AbortSignal\.timeout\(6500\)/);
  assert.match(js,/AbortSignal\.timeout\(5500\)/);
  assert.match(js,/window\.__waspBoot\?\.status\('Peer snapshots'/);
  assert.match(js,/window\.__waspBoot\?\.status\('Music index'/);
});

test('compact menu keeps all account links and all six routes',()=>{
  for(const route of ['#profile','#profile/discover','#profile/account','#profile/connections','#user/private'])assert.ok(html.includes(`href="${route}"`));
  assert.match(html,/id="userLogout"/);
  assert.match(css,/\.account-menu \.account-drop\{width:min\(242px/);
  assert.match(css,/\.account-menu \.account-drop a,\.account-menu \.account-drop button\{font-size:12px;min-height:38px/);
  assert.match(js,/void logOutWithoutReload\(\)/);
});

test('boot diagnostic reports never include query strings or response bodies',()=>{
  const {trace}=traceEnvironment();
  trace.status('Songs','GET /api/tracks');
  const report=trace.report();
  assert.match(report,/GET \/api\/tracks/);
  assert.doesNotMatch(report,/Cookie|Authorization|password=/i);
  assert.match(html,/Never logs private/);
  assert.match(css,/prefers-reduced-motion/);
});

test('existing WASP animated loader stays centered over the diagnostic background',()=>{
  assert.match(html,/<div class="boot-main">[\s\S]*?<img id="bootIcon" class="boot-icon" src="\/nav-icons\/singer\.gif"/);
  assert.match(html,/<div class="boot-track"[^>]*><i id="bootFill"/);
  assert.match(css,/\.boot-trace\{position:absolute;inset:0;z-index:0/);
  assert.match(css,/\.boot-main\{position:relative;z-index:2/);
  assert.doesNotMatch(css,/grid-template-columns:minmax\(280px,43%\)/);
  assert.match(css,/\.boot-track\{width:min\(420px,78vw\);height:22px;border:2px solid #f4f4f4/);
  assert.match(js,/BOOT_STAGE_ICONS\[label\]/);
  assert.match(js,/fill\.style\.width = progress/);
});
