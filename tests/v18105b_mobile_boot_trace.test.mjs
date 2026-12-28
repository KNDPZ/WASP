import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const mobile=css.slice(css.indexOf('@media(max-width:760px){\n .boot{'));
test('boot trace has solid black background with no scanline overlay',()=>{
  assert.match(css,/\.boot\{position:fixed;[^}]*background:#000;/);
  assert.match(css,/\.boot-trace::before\{content:none;display:none\}/);
  assert.doesNotMatch(css,/repeating-linear-gradient\(180deg/);
  assert.match(css,/\.boot-trace\{[^}]*background:transparent/);
});
test('narrow viewport boot events occupy full remaining height from the header',()=>{
  assert.match(mobile,/\.boot-events\{position:relative;[^}]*max-height:none;[^}]*flex:1 1 auto;/);
  assert.doesNotMatch(mobile,/max-height:min\(31vh,210px\)/);
  assert.match(mobile,/\.boot-events\{[^}]*background:transparent/);
  assert.match(mobile,/\.boot-trace\{padding:12px;gap:6px/);
});
test('full-height logs stay visually underneath unchanged WASP loading animation',()=>{
  assert.match(css,/\.boot-main\{position:relative;z-index:2/);
  assert.match(mobile,/\.boot-main::before\{content:none;display:none\}/);
  assert.match(html,/<img id="bootIcon" class="boot-icon" src="\/nav-icons\/singer\.gif"/);
  assert.match(html,/<div class="boot-track"[^>]*><i id="bootFill"/);
  assert.match(js,/BOOT_STAGE_ICONS\[label\]/);
});
test('boot log remains scrollable without a visible scrollbar',()=>{
  assert.match(css,/\.boot-events\{[^}]*overflow-y:auto;[^}]*scrollbar-width:none;/);
  assert.match(css,/\.boot-events::-webkit-scrollbar\{width:0;height:0;display:none\}/);
});
test('version metadata and asset references align',()=>{
  assert.equal(pkg.version,'19.3.1b');
  assert.equal(pkg.waspVersion,'19.3.1b');
  assert.match(html,/\/style\.css\?v=19\.3\.1b/);
  assert.match(html,/WASP v19\.3\.1b — Frontend Delivery and Static Asset Optimization/);
});
