import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/style.css');
test('18.8 mobile header has accessible burger by shared search and existing account control',()=>{
 assert.match(html,/id="mobileNavToggle"[^>]+aria-label="Open navigation menu"[^>]+aria-expanded="false"[^>]+aria-controls="mobileNav"/);
 assert.ok(html.indexOf('id="mobileNavToggle"')<html.indexOf('id="q"'));
 assert.ok(html.indexOf('id="q"')<html.indexOf('id="accountMenu"'));
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/\.app \.stick #q\{flex:1 1 0!important/);
});
test('18.8 menu uses the existing routes and icons with close, Escape, breakpoint and navigation cleanup',()=>{
 assert.match(html,/id="mobileNav"/);
 assert.match(html,/id="mobileNavClose"/);
 assert.match(js,/const mobileNavMedia=window\.matchMedia\('\(max-width:760px\)'\)/);
 assert.match(js,/mobileNavToggle\.addEventListener\('click'/);
 assert.match(js,/mobileNavClose\.addEventListener\('click'/);
 assert.match(js,/event\.key==='Escape'/);
 assert.match(js,/window\.addEventListener\('hashchange',\(\)=>setMobileNavOpen\(false\)\)/);
 assert.match(js,/mobileNav\.inert=mobileNavMedia\.matches && !active/);
 assert.match(css,/body\.mobile-nav-open \.app>\.side\{display:flex/);
 assert.match(css,/\.app>\.side #nav\{order:1;display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(js,/NAV_ICONS\[k\]/);
});
test('18.8 mobile footer moves site branding and credits below navigation, not above search',()=>{
 assert.match(css,/\.app>\.side #brand\{order:2/);
 assert.match(css,/\.app>\.side #sidebarFooter\{order:3/);
 assert.match(css,/\.app>\.side #brand \.mini-brand-icon\{display:block/);
 assert.match(css,/\.app>\.side \.sidebar-release/);
 assert.match(html,/id="favicon" href="\/wasp-icon\.png"/);
});
test('18.8 three-column artists and playlists retain original audio player, volume and queue markup',()=>{
 for(const cl of ['artist-progressive-grid','browse-page-grid','mobile-playlist-grid','artist-releases.grid','my-playlists-grid'])assert.ok(css.includes(cl),cl);
 assert.match(js,/mobile-playlist-grid/);
 assert.match(js,/my-playlists-grid/);
 for(const id of ['player','audio','pp','seek','qbtn','upnext','lyrics'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(css,/\.app>\.side\{display:none;position:fixed/);
});
test('18.8 version metadata, public cache keys and Portainer identity are consistent',()=>{
 assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
 assert.match(read('src/index.js'),/const BUILD_LABEL = "Progressive Startup & HIVE Loading Optimization"/);
 for(const s of ['public/index.html','public/admin.html','public/telemetry.html','public/app.js'])assert.ok(read(s).includes('18.9.0'),s);
 assert.match(read('docker-compose.yml'),/container_name: wasp-v16-staging/);
 assert.match(read('docker-compose.yml'),/  wasp-v16:/);
});
