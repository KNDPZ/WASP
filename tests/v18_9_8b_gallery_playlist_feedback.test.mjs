import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const source=f=>readFileSync(new URL(f,root),'utf8');
const js=source('public/app.js'),css=source('public/style.css'),html=source('public/index.html');
const pkg=JSON.parse(source('package.json'));

test('hotfix upgrade declares 18.9.8c and includes user supplied spinner unchanged',()=>{
  assert.equal(pkg.waspVersion,'18.10.0c');
  assert.match(html,/app\.js\?v=18\.10\.0c/);
  assert.equal(statSync(fileURLToPath(new URL('public/assets/playlist-loading.gif',root))).size,133541);
});
test('playlist tools contain aligned accessible SVG buttons and avoid emoji glyph layout',()=>{
 for(const id of ['playlistRailHubSettings','playlistRailDelete','playlistRailClose','playlistRailSettings','playlistTrackDelete','playlistTrackClose']){
  const match=html.match(new RegExp('<button[^>]+id="'+id+'"[^>]*>([\\s\\S]*?)<\\/button>'));
  assert.ok(match,'missing '+id);
  assert.match(match[1],/<svg\b/);
  assert.match(match[0],/aria-label=/);
 }
 assert.match(css,/\.playlist-rail-action svg,#playlistTrackClose svg\{width:27px/);
});
test('playlist saves and deletions report progress before notifications',()=>{
 assert.match(js,/function playlistPending\(modal,busy/);
 assert.match(js,/playlistPending\(modal,true\);await new Promise\(requestAnimationFrame\)/);
 assert.match(js,/playlistPending\(modal,true,'Deleting playlist…'\)/);
 assert.match(js,/playlist-loading\.gif/);
 assert.match(js,/Saving playlist songs…/);
 assert.match(css,/\.playlist-save-progress\[hidden\]/);
});
test('owner playlist hero shares public layout with owner-only settings and draft edit actions',()=>{
 assert.match(js,/playlistHero\(p,ids,p\.is_public\?'Public user playlist':'Private playlist',\{owned:true\}\)/);
 assert.match(js,/function playlistHero\(p,ids,subtitle,\{owned=false\}=\{\}\)/);
 assert.match(js,/id="playlistCog"/);
 assert.match(js,/id="playlistDraftToolbar"/);
 assert.match(js,/id="playlistDuplicateScan"/);
 assert.match(css,/\.owned-playlist-header\.owned-playlist-public-layout\{/);
});
test('gallery navigation covers transparent left/right halves',()=>{
 assert.match(css,/\.bioscrapper-gallery-arrow\{top:0;bottom:0;z-index:2;[^\n]*width:50%/);
 assert.match(css,/\.bioscrapper-gallery-stage\{position:relative;background:transparent/);
 assert.match(css,/\.bioscrapper-gallery-main\{position:relative;z-index:1;pointer-events:none/);
 assert.match(js,/data-bioscrapper-prev/);
 assert.match(js,/data-bioscrapper-next/);
});
test('thumbnail wheel scroll stays local and gallery transitions respect reduced motion',()=>{
 assert.match(js,/\.addEventListener\('wheel',event=>/);
 assert.match(js,/strip\.scrollLeft\+=delta/);
 assert.match(js,/\{passive:false\}/);
 assert.match(js,/image\.classList\.add\('bio-photo-enter'\)/);
 assert.match(css,/@keyframes bio-photo-enter/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
test('artist Popular and release rows have container-specific responsive columns',()=>{
 assert.match(css,/\.artist-popular-row\{display:grid;grid-template-columns:minmax\(0,1fr\) 110px/);
 assert.match(css,/\.artist-popular-row>\.track-row-wrap\{min-width:0/);
 assert.match(css,/@container \(max-width:650px\)/);
 assert.match(css,/\.artist-release-songs,\.artist-release-expanded\{container-type:inline-size\}/);
});
