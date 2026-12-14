import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeMarque,mergeMarqueHtml,splitMarqueHtml,MARQUE_DEFAULTS,marqueDurationSeconds,marqueText} from '../public/wasp-marque-config.mjs';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
test('Existing marque settings default to readable 55 px/s without changing the enabled flag',()=>{
 const old='<!-- WASP_MARQUEE_V1895:'+encodeURIComponent(JSON.stringify({enabled:true,position:'bottom',message:'ALERT',background:'#ffff00',foreground:'#000000'}))+' -->';
 const cfg=splitMarqueHtml(old).config;
 assert.equal(cfg.enabled,true);assert.equal(cfg.speed,55);assert.equal(cfg.message,'ALERT');
 assert.equal(MARQUE_DEFAULTS.enabled,false);
});
test('Admin speed control is saved and restored without modifying existing slides',()=>{
 const html='<h2>My existing Featured Slide</h2>';
 const modified=mergeMarqueHtml(html,{enabled:true,message:'THIS IS A MUCH LONGER MESSAGE THAT SHOULD BE READABLE',speed:30});
 assert.equal(splitMarqueHtml(modified).config.speed,30);
 assert.equal(splitMarqueHtml(modified).html,html);
});
test('Extreme or malformed speeds are safely normalized',()=>{
 assert.equal(normalizeMarque({speed:-5}).speed,20);
 assert.equal(normalizeMarque({speed:999}).speed,120);
 assert.equal(normalizeMarque({speed:'bad'}).speed,55);
 assert.equal(normalizeMarque({speed:48}).speed,50);
});
test('Longer messages increase duration instead of scroll speed',()=>{
 assert.equal(marqueDurationSeconds(550,55),10);
 assert.equal(marqueDurationSeconds(2200,55),40);
 assert.equal(marqueDurationSeconds(2200,110),20);
 assert.match(marqueText('WARNING',1),/WARNING/);
});
test('UI adds speed beside text color and animation uses measured distance',()=>{
 const admin=read('../public/wasp-marque-admin.mjs');
 const home=read('../public/wasp-marque-config.mjs');
 const css=read('../public/wasp-marque.css');
 assert.match(admin,/closest\('\.wasp-marque-colors'\)/);
 assert.match(admin,/type='range'/);
 assert.match(admin,/marqueSpeedValue/);
 assert.match(home,/getBoundingClientRect\(\)\.width/);
 assert.match(css,/var\(--marque-duration/);
});
test('Build script synchronizes Worker, sidebar, and asset cache versions',()=>{
 const meta=JSON.parse(read('../package.json'));
 const docker=read('../Dockerfile');
 const sync=read('../scripts/sync-version.mjs');
 assert.equal(meta.waspVersion,'18.9.5a');
 assert.match(meta.scripts['build:docs'],/sync-version/);
 assert.match(docker,/COPY public \.\/public\s+#[^\n]*\nRUN node scripts\/sync-version\.mjs/);
 assert.match(sync,/src\/index\.js/);
 assert.match(sync,/sidebarRelease/);
 assert.match(sync,/public\/app\.js/);
});
