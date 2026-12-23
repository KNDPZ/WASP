import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const caddy=readFileSync(new URL('../docker/Caddyfile',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('startup hotfix preserves gzip and updated version metadata',()=>{
  assert.equal(pkg.version,pkg.waspVersion);
  assert.match(html,new RegExp('/app\\.js\\?v='+pkg.version.replaceAll('.','\\.')));
  assert.match(html,new RegExp('WASP v'+pkg.version.replaceAll('.','\\.')));
});
test('the timed partial page reveal has been retired in favor of truthful boot diagnostics',()=>{
  assert.doesNotMatch(app,/showStartupShellWhileCatalogueLoads/);
  assert.match(app,/window\.__waspBoot\?\.ready\(\);hideBoot\(\)/);
  assert.match(app,/if\(!background&&\(t\.fail/);
});
test('failed script and slow requests are separately reported without opening browser console',()=>{
  assert.match(html,/window\.__waspAppStarted/);
  assert.match(html,/scriptFailures/);
  assert.match(html,/id="bootEvents"/);
  assert.match(html,/id="bootCopy"/);
  assert.doesNotMatch(html,/A WASP script could not load\./);
});
test('required library failure keeps the boot screen visible for retry',()=>{
  assert.match(app,/window\.__waspBoot\?\.error\('Initial catalogue',loadError\)/);
  assert.match(app,/initialCatalogueFinished=true;\s*paintBoot\(100/);
  assert.match(html,/id="bootRetry"/);
});
test('compresses large JSON on Docker endpoints, without changing music mounts',()=>{
  assert.equal(caddy.match(/encode gzip/g)?.length,2);
  assert.match(caddy,/:80\s*\{/);
  assert.match(caddy,/reverse_proxy 127\.0\.0\.1:8788/);
});
