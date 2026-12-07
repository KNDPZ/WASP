import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {radioIds} from '../public/radio.js';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');

test('WASP albums expand inside their grid row and can collapse',()=>{
  assert.match(app,/function insertAlbumDetailBelowRow\(/);
  assert.match(app,/last\.after\(panel\)/);
  assert.match(app,/selectedAlbumGridKey===key/);
  assert.match(app,/data-album-expand/);
  assert.match(css,/\.album-grid-detail\s*,\s*\.artist-release-inline\s*\{grid-column:1\/-1/);
});

test('artist discography panel expands inside album row',()=>{
  assert.match(app,/data-release-expanded-index=/);
  assert.match(app,/insertAlbumDetailBelowRow\(tile,panel\)/);
  assert.match(app,/\[data-artist-release="\$\{expanded\}"\]/);
});

test('album track clicks use the chosen track and release queue',()=>{
  assert.match(app,/r\.closest\('\[data-release-expanded-index\], \[data-release-item\], \[data-album-grid-index\]'\)/);
  assert.match(app,/startQueue\(albumIds,chosen,/);
  assert.match(app,/startQueue\(view\.ids,chosen,view\.label,view\.pl\)/);
});

test('current-song radio exists, remains available, and starts with selected track',()=>{
  assert.match(html,/id="trackRadio"/);
  assert.match(app,/async function startTrackRadio\(track=cur\(\)\)/);
  assert.match(app,/window\.waspMobileTrackRadio=\(\)=>startTrackRadio\(cur\(\)\)/);
  assert.match(app,/const ordered=\[track\.id,/);
  const songs=[
    {id:'one',artist:'Linkin Park',title:'One'},
    {id:'two',artist:'Linkin Park',title:'Two'},
    {id:'three',artist:'Another Artist',title:'Three'}
  ];
  const result=radioIds(songs,{},'Linkin Park',{target:12,min:3,seedCount:2,first:songs[0]});
  assert.equal(result.ids[0],'one');
  assert.ok(result.ids.length>=2);
});

test('release labels and docs are updated to v18.8.0d',()=>{
  assert.match(html,/WASP v18\.8\.0d/);
  assert.match(readFileSync(new URL('../package.json',import.meta.url),'utf8'),/"version": "18\.8\.0d"/);
  assert.ok(existsSync(new URL('../docs/V18-8-0D-INLINE-ALBUM-TRACK-RADIO.md',import.meta.url)));
});
