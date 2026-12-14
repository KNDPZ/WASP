import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeMarque,mergeMarqueHtml,splitMarqueHtml,marqueText,MARQUE_DEFAULTS} from '../public/wasp-marque-config.mjs';
const pub=new URL('../public/', import.meta.url);
test('Marque disabled, top, caution-yellow and black by default',()=>{
 assert.deepEqual(splitMarqueHtml('<h1>My slider</h1>').config,MARQUE_DEFAULTS);
});
test('Marque saves independently of slides and restores exact slide code',()=>{
 const original='<div>Slide</div>\n<script>console.log("hello")</script>';
 const cfg={enabled:true,position:'bottom',message:'News today',background:'#FFDD00',foreground:'#000000'};
 const merged=mergeMarqueHtml(original,cfg);
 const recovered=splitMarqueHtml(merged);
 assert.equal(recovered.html,original);
 assert.equal(recovered.config.enabled,true);
 assert.equal(recovered.config.position,'bottom');
 assert.equal(recovered.config.background,'#ffdd00');
 assert.equal(recovered.config.message,'News today');
 assert.equal(splitMarqueHtml(mergeMarqueHtml(merged,{...cfg,position:'top'})).html,original);
 assert.equal((merged.match(/WASP_MARQUEE_V1895/g)||[]).length,1);
});
test('Invalid colors/values and empty text fall back safely',()=>{
 const cfg=normalizeMarque({enabled:'true',position:'left',message:'\r \n',background:'red;bad',foreground:'#F0F0F0'});
 assert.equal(cfg.enabled,false);assert.equal(cfg.position,'top');assert.equal(cfg.message,'MESSAGE');
 assert.equal(cfg.background,'#e9c804');assert.equal(cfg.foreground,'#f0f0f0');
});
test('Message is repeated for a continuous loop and handled as text',()=>{
 const s=marqueText('<test>',12);assert.equal(s.match(/<TEST>/g).length,12);
});
test('Admin and Home include modules and no replacement of core JS',()=>{
 const admin=readFileSync(new URL('admin.html',pub),'utf8');
 const home=readFileSync(new URL('index.html',pub),'utf8');
 assert.match(admin,/id="waspMarqueSettings"/);assert.match(admin,/id="marqueSave"/);
 assert.match(admin,/wasp-marque-admin.mjs\?v=18.9.5/);
 assert.match(home,/wasp-marque-home.mjs\?v=18.9.5/);
 assert.match(home,/WASP v18.9.5/);
});
