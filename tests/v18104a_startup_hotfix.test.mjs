import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const caddy=readFileSync(new URL('../docker/Caddyfile',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('hotfix release version and all critical boot imports match',()=>{
  assert.equal(pkg.version,'18.10.4a');
  assert.equal(pkg.waspVersion,pkg.version);
  assert.match(html,/src="\/app\.js\?v=18\.10\.4a"/);
  assert.match(html,/WASP v18\.10\.4a/);
});
test('app shell is shown after an 8-second grace period without touching audio',()=>{
  assert.match(app,/setTimeout\(showStartupShellWhileCatalogueLoads,8000\)/);
  assert.match(app,/if\(initialCatalogueFinished \|\| !loadingCatalogue \|\| startupShellShown\)return;/);
  const section=app.slice(app.indexOf('function showStartupShellWhileCatalogueLoads'), app.indexOf('window.__waspAppStarted=true'));
  assert.match(section,/renderNav\(/);
  assert.match(section,/hideBoot\(\)/);
  assert.doesNotMatch(section,/audio\.(?:pause|load)|\.src=/);
  assert.match(app,/initialCatalogueFinished=true;paintBoot\(100/);
});
test('slow song catalogue does not show false script failure',()=>{
  assert.match(html,/window\.__waspAppStarted/);
  assert.match(html,/if\(appStarted\)/);
  assert.match(html,/The music catalogue is still loading/);
  assert.match(html,/WASP could not start because a script failed to load/);
  assert.doesNotMatch(html,/A WASP script could not load\./);
});
test('navigation placeholder is not displayed as an empty music library',()=>{
  assert.match(app,/loadingCatalogue && !initialCatalogueFinished/);
  assert.match(app,/Loading the music library/);
  assert.match(app,/renderProfileWorkspace/);
});
test('compresses large JSON on Docker endpoints, without changing music mounts',()=>{
  assert.equal(caddy.match(/encode gzip/g)?.length,2);
  assert.match(caddy,/:80\s*\{/);
  assert.match(caddy,/reverse_proxy 127\.0\.0\.1:8788/);
});
