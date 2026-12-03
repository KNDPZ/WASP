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

test('zero plays stay dark and the busiest day is brightest',()=>{
 assert.equal(color(0,100),0);
 assert.equal(color(100,100),8);
 assert.equal(color(1,1),8);
});

test('nonzero days use eight 12.5% activity shades with inclusive upper edges',()=>{
 for(let level=1;level<=8;level++){
   const atTop=level*10;
   assert.equal(color(atTop,80),level);
   if(level<8)assert.equal(color(atTop+1,80),level+1);
 }
 assert.equal(color(1,80),1);
 assert.equal(color(79,80),8);
});

test('eight-shade intensity scales relative to the busiest day',()=>{
 assert.equal(color(5,40),1);
 assert.equal(color(10,40),2);
 assert.equal(color(20,40),4);
 assert.equal(color(30,40),6);
 assert.equal(color(40,40),8);
});

test('legend and cache-busted asset version mention the updated heatmap behavior',()=>{
 assert.match(src,/Zero plays to highest daily plays/);
 assert.match(src,/darkest block means 0 plays/i);
 assert.match(readFileSync(join(root,'telemetry.html'),'utf8'),/telemetry-view\.js\?v=18\.5\.0b/);
});
