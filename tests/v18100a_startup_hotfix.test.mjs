import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('social profile is loaded lazily; main module has no static dependency',()=>{
  assert.doesNotMatch(app,/^import\s*\{\s*renderBioProfile/m);
  assert.match(app,/import\('\/social-profile\.mjs\?v=18\.10\.0c'\)/);
  assert.match(app,/const \{renderBioProfile\}=await loadSocialProfileModule\(\)/);
  assert.match(app,/const \{renderUserDirectory\}=await loadSocialProfileModule\(\)/);
});
test('standalone boot watchdog explains stalled startup without erasing loading state',()=>{
  assert.match(html,/waspBootDiagnostic/);
  assert.match(html,/45\s*000/);
  assert.match(html,/\/api\/tracks/);
  assert.match(html,/WASP v18\.10\.0c/);
});
