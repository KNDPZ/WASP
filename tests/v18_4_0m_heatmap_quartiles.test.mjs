import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import vm from 'node:vm';
const root=join(dirname(fileURLToPath(import.meta.url)),'../public');
const src=readFileSync(join(root,'telemetry-view.js'),'utf8');
const heat=src.match(/function heatColor\(plays,maxPlays\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(heat,'quartile heat intensity function exists');
const color=vm.runInNewContext(heat+';heatColor');

test('zero plays stay dark and the busiest day is brightest',()=>{
 assert.equal(color(0,100),0);
 assert.equal(color(100,100),4);
 assert.equal(color(1,1),4);
});

test('nonzero days use all four quartile shades',()=>{
 assert.equal(color(1,100),1);
 assert.equal(color(25,100),1);
 assert.equal(color(26,100),2);
 assert.equal(color(50,100),2);
 assert.equal(color(51,100),3);
 assert.equal(color(75,100),3);
 assert.equal(color(76,100),4);
 assert.equal(color(100,100),4);
});

test('quartile shading scales relative to the highest day in the selected range',()=>{
 assert.equal(color(10,40),1);
 assert.equal(color(20,40),2);
 assert.equal(color(30,40),3);
 assert.equal(color(40,40),4);
});

test('legend and cache-busted asset version mention the updated heatmap behavior',()=>{
 assert.match(src,/Zero plays to highest daily plays/);
 assert.match(src,/darkest block means 0 plays/i);
 assert.match(readFileSync(join(root,'telemetry.html'),'utf8'),/telemetry-view\.js\?v=18\.4\.0m/);
});
