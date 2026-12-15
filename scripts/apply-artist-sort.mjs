/**
 * WASP v18.9.5b — source-only updater, anchored to v18.9.5a, no music APIs touched.
 * Run from a CLEAN checkout of KNDPZ/WASP main. No rewriting from an old app.js snapshot.
 * Safe to rerun after a successful patch. Stops on upstream drift.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=process.cwd();
const read=(path)=>readFileSync(resolve(root,path),'utf8');
const write=(path,contents)=>writeFileSync(resolve(root,path),contents,'utf8');
function replaceExactly(content,anchor,replacement,path){
  const first=content.indexOf(anchor);
  if(first<0 || content.indexOf(anchor,first+anchor.length)>=0)throw Error(`Expected exactly one anchor in ${path}: ${anchor.slice(0,95)}`);
  return content.slice(0,first)+replacement+content.slice(first+anchor.length);
}
function patchApp(source){
  if(source.includes('/* WASP_ARTIST_SORT_V1895B */'))return source;
  let updated=source;
  const importLine="import { sortArtistEntries } from '/artists-sort.mjs?v=18.9.5b';\n";
  const importAnchor="import { buildArtistIndex } from \"/artist-index.mjs\";";
  updated=replaceExactly(updated,importAnchor,importAnchor+'\n'+importLine.trimEnd(),'public/app.js');
  const sortAnchor='const ARTIST_BATCH_SIZE = 48;';
  const sortControls=`/* WASP_ARTIST_SORT_V1895B */
let artistListSortMode = 'name';
let artistListSortReverse = false;
function initArtistListSort(){
  const search=$('#q');
  if(!search||$('#artistListSort'))return;
  const controls=document.createElement('div');
  controls.id='artistListSort';
  controls.className='artist-list-sort';
  controls.hidden=true;
  controls.innerHTML='<label for="artistListSortMode">Sort by</label>'+
    '<select id="artistListSortMode" aria-label="Sort artists by"><option value="name">Name</option><option value="songs">Songs</option></select>'+
    '<button type="button" id="artistListSortReverse" aria-label="Reverse artist sort" aria-pressed="false" title="Reverse artist sort">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4"/></svg></button>';
  search.insertAdjacentElement('afterend',controls);
  controls.querySelector('#artistListSortMode').addEventListener('change',event=>{
    artistListSortMode=event.target.value==='songs'?'songs':'name';
    if(parse().a==='artists')render();
  });
  controls.querySelector('#artistListSortReverse').addEventListener('click',event=>{
    artistListSortReverse=!artistListSortReverse;
    event.currentTarget.setAttribute('aria-pressed',String(artistListSortReverse));
    event.currentTarget.title=artistListSortReverse?'Normal artist sort':'Reverse artist sort';
    if(parse().a==='artists')render();
  });
}
initArtistListSort();
`;
  updated=replaceExactly(updated,sortAnchor,sortControls+sortAnchor,'public/app.js');
  const pageAnchor='  const { a, arg } = parse();\n';
  const begin=updated.indexOf('function renderPage() {');
  const target=updated.indexOf(pageAnchor,begin);
  if(begin<0||target<0||target>begin+350)throw Error('renderPage routing anchor not found.');
  updated=updated.slice(0,target)+pageAnchor+
    "  const artistListSort=$('#artistListSort');\n  if(artistListSort) artistListSort.hidden=a!=='artists';\n"+
    updated.slice(target+pageAnchor.length);
  const gridStart=updated.indexOf('function artistGrid(el, recent) {');
  const noView=updated.indexOf('  noView();',gridStart);
  if(gridStart<0||noView<0||noView>gridStart+1800)throw Error('artistGrid noView anchor not found.');
  updated=updated.slice(0,noView)+
    '  if(!recent) entries=sortArtistEntries(entries,{mode:artistListSortMode,reverse:artistListSortReverse});\n'+
    updated.slice(noView);
  return updated;
}
const CSS_MARKER='/* WASP_ARTIST_SORT_V1895B */';
function patchCss(original){
  if(original.includes(CSS_MARKER))return original;
  return original.trimEnd()+`\n\n${CSS_MARKER}
.artist-list-sort{display:flex;align-items:center;gap:8px;flex:none;max-width:100%}
.artist-list-sort[hidden]{display:none!important}
.artist-list-sort label{color:var(--muted);font-weight:650;font-size:13px;white-space:nowrap}
.artist-list-sort select{height:44px;max-width:125px;padding:0 32px 0 14px;background:var(--panel);border:1px solid var(--line2);border-radius:22px;color:var(--text);cursor:pointer}
.artist-list-sort button{height:44px;width:44px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line2);background:var(--panel);color:var(--accent);cursor:pointer}
.artist-list-sort button[aria-pressed="true"]{background:var(--accent);color:#131211;border-color:var(--accent)}
.artist-list-sort button:hover{border-color:var(--accent)}
.artist-list-sort button svg{height:21px;width:21px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
@media(max-width:640px){.artist-list-sort{order:3;width:100%;justify-content:flex-start;gap:10px}.artist-list-sort select{flex:0 0 auto}}
`;
}
function patchMetadata(content){
  const pkg=JSON.parse(content);
  if(pkg.waspVersion==='18.9.5b')return content;
  if(pkg.waspVersion!=='18.9.5a')throw Error(`Expected WASP v18.9.5a for upgrade, found ${pkg.waspVersion??'(missing)'}. Stopped without changes.`);
  pkg.version='18.9.5-b.0';
  pkg.waspVersion='18.9.5b';
  pkg.waspReleaseLabel='Artists Name & Song Count Sorting';
  return JSON.stringify(pkg,null,2)+'\n';
}
const app=patchApp(read('public/app.js'));
const css=patchCss(read('public/style.css'));
const pkg=patchMetadata(read('package.json'));
const sync=read('scripts/sync-version.mjs');
const docker=read('Dockerfile');
if(!sync.includes('waspVersion')||!docker.includes('node scripts/sync-version.mjs')){
  throw Error('Existing automatic version synchronization is missing. Stopped without changes.');
}
// All checks passed: only now write the three generated changes.
write('public/app.js',app);
write('public/style.css',css);
write('package.json',pkg);
console.log('WASP v18.9.5b artist list sort applied. Music, scanner and API source untouched.');
