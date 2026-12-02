import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import vm from 'node:vm';
const root=join(dirname(fileURLToPath(import.meta.url)),'../public');
const src=readFileSync(join(root,'telemetry-view.js'),'utf8');
const heat=src.match(/function heatColor\(plays,maxPlays\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(heat,'relative heat intensity function exists');
const color=vm.runInNewContext(heat+';heatColor');
test('no plays remain dark and highest visible count is brightest',()=>{
 assert.equal(color(0,100),0);assert.equal(color(100,100),4);
 assert.equal(color(1,1),4);
});
test('intensity depends on highest daily count, not fixed count threshold',()=>{
 assert.equal(color(10,10),4);
 assert.ok(color(10,10000)<4);
 assert.equal(color(0,0),0);
});
test('colors are monotonic within a range',()=>{
 for(let max of [1,10,100,10000]){
  let previous=0;
  for(let day=0;day<=max;day+=Math.max(1,Math.floor(max/100))){
   const now=color(day,max);assert.ok(now>=previous);previous=now;
  }
 }
});
test('relative scale is applied to days in the rendered heatmap',()=>{
 assert.match(src,/heatColor\(plays,maxPlays\)/);
 assert.match(src,/const maxPlays=Math\.max/);
 assert.match(readFileSync(join(root,'telemetry.html'),'utf8'),/telemetry-view\.js\?v=18\.4\.0m/);
});
