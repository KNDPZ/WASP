import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=read('public/telemetry-view.js');
const fn=js.match(/function heatColor\(plays,maxPlays\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(fn,'heatColor function is present');
const level=vm.runInNewContext(fn+';heatColor');

test('no plays are always level zero, max is level eight',()=>{
 for(const max of [0,1,2,9,80,100,10000]){
  assert.equal(level(0,max),0);
  if(max>0)assert.equal(level(max,max),8);
 }
 assert.equal(level(-1,80),0);
 assert.equal(level(12,0),0);
});

test('each active shade covers exactly one 12.5% interval',()=>{
 // For an 80-play peak, shade k means precisely (k-1)*10 < plays <= k*10.
 for(let plays=1;plays<=80;plays++){
  const expected=Math.ceil(plays/10);
  assert.equal(level(plays,80),expected,`plays=${plays}`);
 }
});

test('relative classification remains monotonic across differing activity scales',()=>{
 for(const max of [1,2,8,40,80,100,1000,10000]){
  let prev=0;
  for(let plays=0;plays<=max;plays+=Math.max(1,Math.floor(max/100))){
   const current=level(plays,max);
   assert.ok(current>=prev && current<=8,`plays=${plays}, peak=${max}`);
   prev=current;
  }
 }
});

test('calendar and Less/More legend use exactly the same nine CSS levels',()=>{
 const css=read('public/telemetry.css');
 for(let i=0;i<=8;i++){
  assert.match(css,new RegExp('\\.heat-day\\.level-'+i+'[^\\n]*\\.heatmap-legend \\.level-'+i+'\\{background:'));
 }
 assert.match(js,/\[0,1,2,3,4,5,6,7,8\]\.map\(level=>/);
 assert.match(js,/heatColor\(plays,maxPlays\)/);
 assert.match(js,/const maxPlays=Math\.max/);
 assert.match(js,/<span>Less<\/span>/);
 assert.match(js,/<span>More<\/span>/);
 assert.doesNotMatch(js,/Daily play usage/);
});

test('small visual-only release updates version, CSS and JS cache-busting',()=>{
 assert.equal(JSON.parse(read('package.json')).version,'18.5.0c');
 assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.5\.0c"/);
 assert.match(read('public/index.html'),/WASP v18\.5\.0c — Artist Identity, Listening & Playlist Navigation/);
 assert.match(read('public/telemetry.html'),/telemetry\.css\?v=18\.5\.0c/);
 assert.match(read('public/telemetry.html'),/telemetry-view\.js\?v=18\.5\.0c/);
});
