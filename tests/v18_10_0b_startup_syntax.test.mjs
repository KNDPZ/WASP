import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const code=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

test('published-links renderer closes insertAdjacentHTML call before attaching events',()=>{
  const start=code.indexOf("place.insertAdjacentHTML('beforeend',`<div class=\"settings-panel\"><h3>Publish WASP links");
  assert.ok(start>=0, 'publishing UI exists in the startup module');
  const end=code.indexOf("place.querySelector('#requestPublish')", start);
  assert.ok(end>start);
  const section=code.slice(start,end);
  assert.match(section, /No links published yet\.<\/p>'}\s*<\/div><\/div>`\);/);
});

test('the repaired app and top-level asset use the current release label',()=>{
  assert.match(code, /18\.10\.0b/);
  const index=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(index, /app\.js\?v=18\.10\.0b/);
});
