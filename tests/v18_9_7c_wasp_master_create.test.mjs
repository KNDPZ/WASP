import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeArtistSearchResults} from '../src/artist-merge-search.js';
import {normalizePollenGroups} from '../src/pollen-merge.js';
import {prepareWaspMaster} from '../src/wasp-master-create.js';

const read=relative=>readFileSync(new URL('../'+relative,import.meta.url),'utf8');

test('WASP-only master creation provides artist autocomplete and reachable results',()=>{
 const html=read('public/admin.html'),js=read('public/admin.js');
 for(const id of ['waspNewMasterName','waspMasterSuggestions','waspMasterHint','waspCreateMaster'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/role="combobox"/);assert.match(html,/role="listbox"/);
 assert.match(js,/\/api\/bioscrapper\/admin\/artist-search\?q=/);
 assert.match(js,/function waspMasterPick\(/);
 assert.match(js,/waspMasterInput\.addEventListener\('keydown'/);
 assert.match(js,/data-wasp-master-result/);
});
test('creating a master is persistent and authenticated, independent of PollenForager',()=>{
 const server=read('src/index.js'),ui=read('public/admin.js');
 assert.ok(server.includes("if(path==='/api/bioscrapper/admin/master-create' && m==='POST')"));
 assert.ok(server.includes("if(adminRoute && (await sessionInfo(req,env))?.role!=='admin')"));
 assert.match(server,/pollen_merge_groups',\?\) ON CONFLICT\(key\)/);
 assert.ok(ui.includes("post('/api/bioscrapper/admin/master-create'"));
 assert.match(ui,/pollenMergeChosen\.add\(g\.master_artist_id\)/);
 assert.match(ui,/pollenMasterSearch'\)\.value=''/);
});
test('the AC/DC and Unicode catalogue names may be selected as exact masters',()=>{
 const rows={local:[{artist:'AC/DC',song_count:119},{artist:'+α/あるふぁきゅん。',song_count:9}]};
 assert.equal(mergeArtistSearchResults(rows,'AC/DC')[0].name,'AC/DC');
 assert.equal(mergeArtistSearchResults(rows,'あるふぁ')[0].name,'+α/あるふぁきゅん。');
 const groups=normalizePollenGroups([{master_artist_id:'wasp_abc',master_name:'AC/DC',primary_wasp_name:'AC/DC',wasp_aliases:['AC/DC'],manual:true}],{allowCustom:true});
 assert.equal(groups[0].wasp_aliases[0],'AC/DC');
});
test('same solo artist cannot be assigned to two independently saved masters',()=>{
 assert.throws(()=>normalizePollenGroups([
  {master_artist_id:'wasp_1',master_name:'AC/DC',primary_wasp_name:'AC/DC',wasp_aliases:['AC/DC'],manual:true},
  {master_artist_id:'wasp_2',master_name:'Some Other Master',primary_wasp_name:'AC/DC',wasp_aliases:['AC/DC'],manual:true}
 ],{allowCustom:true}),/multiple/);
});

test('WASP-only master is saved with an exact selected catalogue credit',()=>{
 const created=prepareWaspMaster([], {name:'AC/DC',source_artist:'AC/DC'},'wasp_0123456789ab');
 assert.equal(created.item.manual,true);
 assert.deepEqual(created.items[0].wasp_aliases,['AC/DC']);
 assert.equal(created.items[0].master_artist_id,'wasp_0123456789ab');
});
test('new master preserves existing mappings and refuses duplicate or conflicting credits',()=>{
 const older=prepareWaspMaster([],{name:'Sabaton'},'wasp_0123456789ab');
 const created=prepareWaspMaster(older.items,{name:'AC/DC'},'wasp_2233456789ab');
 assert.equal(created.items.length,2);
 assert.throws(()=>prepareWaspMaster(created.items,{name:'aC/Dc'},'wasp_3333456789ab'),/already exists/);
 assert.throws(()=>prepareWaspMaster(created.items,{name:'Other name',source_artist:'AC/DC'},'wasp_4443456789ab'),/multiple/);
 assert.throws(()=>prepareWaspMaster(created.items,{name:'Bad\nName'},'wasp_5553456789ab'),/Valid/);
});
