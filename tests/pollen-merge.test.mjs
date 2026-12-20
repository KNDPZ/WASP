import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePollenGroups,selectApprovedPollenGroups,findMasterGroup} from '../src/pollen-merge.js';
import {artistMergeLookup,mergedCreditNames,groupForArtist} from '../public/artist-merges.mjs';
const remote=[{master_artist_id:'master-1',master_name:'+α / Alfakyun',primary_wasp_name:'+a',wasp_aliases:['+a','+α/あるふぁきゅん。'],mapping_kind:'administrator-approved-name-group'}];
const byTrack=t=>t.artists||[t.artist];
test('PollenForager master list preserves Unicode and exact aliases',()=>{
 const [g]=normalizePollenGroups(remote);
 assert.equal(g.master_name,'+α / Alfakyun');
 assert.equal(g.wasp_aliases.length,2);
 const lookup=artistMergeLookup([g]);
 assert.equal(groupForArtist('+α/あるふぁきゅん。',lookup).master_name,g.master_name);
 assert.equal(groupForArtist('+a',lookup).master_name,g.master_name);
 assert.equal(groupForArtist('+another artist',lookup),null);
});
test('credit merging changes only returned display values, not track objects or audio identifiers',()=>{
 const lookup=artistMergeLookup(normalizePollenGroups(remote));
 const t={id:'route|track-123',artists:['+a'],title:'Song',album:'Record',plays:7};
 assert.deepEqual(mergedCreditNames(t,byTrack,lookup),['+α / Alfakyun']);
 assert.equal(t.artists[0],'+a');assert.equal(t.id,'route|track-123');assert.equal(t.plays,7);
});
test('approved exact full collaboration credit adds master without deleting collaborators',()=>{
 const [g]=normalizePollenGroups([{master_artist_id:'sab',master_name:'Sabaton',primary_wasp_name:'Sabaton',wasp_aliases:['Sabaton & Tina Guo']}]);
 const lookup=artistMergeLookup([g]);
 const t={id:'1',artists:['Sabaton','Tina Guo'],artist:'Sabaton & Tina Guo'};
 assert.deepEqual(mergedCreditNames(t,byTrack,lookup),['Sabaton','Tina Guo']);
 // Sabaton is already present; the collaborator remains available independently.
 assert.deepEqual(mergedCreditNames({artists:['Other','Tina Guo'],artist:'Sabaton & Tina Guo'},byTrack,lookup),['Other','Tina Guo','Sabaton']);
});
test('separate artists cannot share an exact alias or master display name',()=>{
 assert.throws(()=>normalizePollenGroups([
  {master_artist_id:'british',master_name:'Kyla Reid',primary_wasp_name:'Kyla UK',wasp_aliases:['Kyla']},
  {master_artist_id:'filipino',master_name:'Kyla PH',primary_wasp_name:'Kyla PH',wasp_aliases:[' kyla ']}
 ]),/multiple master/);
 assert.throws(()=>normalizePollenGroups([{master_artist_id:'m1',master_name:'Kyla',wasp_aliases:['foo']},
  {master_artist_id:'m2',master_name:'FOO',wasp_aliases:['bar']}]),/Master name conflicts/);
});
test('manual additions must preserve upstream master ID and approved aliases',()=>{
 const [base]=normalizePollenGroups(remote);
 assert.equal(selectApprovedPollenGroups([{...base,wasp_aliases:[...base.wasp_aliases,'+a & Another Artist']}],remote)[0].wasp_aliases.length,3);
 assert.throws(()=>selectApprovedPollenGroups([{...base,wasp_aliases:['just an unrelated artist']}],remote),/retained/);
 assert.throws(()=>selectApprovedPollenGroups([{...base,master_artist_id:'unknown'}],remote),/no longer published/);
});
test('master grouping is always absent with disabled or empty map',()=>{
 const t={id:1,artists:['Kyla']};
 assert.deepEqual(mergedCreditNames(t,byTrack,artistMergeLookup([])),['Kyla']);
 assert.equal(findMasterGroup([], 'Kyla'),null);
});
test('collaboration alias can match separate artist arrays without changing either source credit',()=>{
 const lookup=artistMergeLookup(normalizePollenGroups([{master_artist_id:'saba',master_name:'Sabaton',primary_wasp_name:'Sabaton',wasp_aliases:['Sabaton & Tina Guo']}]));
 const t={artists:['SABATON','Tina Guo'],album:'Steel Commander',album_artists:['Sabaton','Tina Guo']};
 assert.deepEqual(mergedCreditNames(t,byTrack,lookup),['Sabaton','Tina Guo']);
 assert.deepEqual(t.artists,['SABATON','Tina Guo']);
});
test('pure non-Latin artist names are no longer normalized to empty keys',async()=>{
 const {artistIdentity}=await import('../public/artist-name.mjs');
 assert.ok(artistIdentity('あるふぁきゅん。').startsWith('unicode '));
 assert.notEqual(artistIdentity('あるふぁきゅん。'),artistIdentity('初音ミク'));
 assert.equal(artistIdentity('Metallica'),'metallica');
});
test('master-profile snapshot uses the explicitly approved ID instead of guessing from name',async()=>{
 const {readBioSnapshot}=await import('../src/bioscrapper-integration.js');
 const calls=[];
 const request=async(_base,_key,path)=>{
   calls.push(path);
   if(path==='/api/v1/artists/masterA')return {id:'masterA',name:'+a',display_name:'Alfakyun'};
   if(path==='/api/v1/artists/masterA/information?enqueue=false')return {sections:{tags:{data:[{name:'utaite'}],source_url:'https://www.last.fm/music/%2Ba',fetched_at:'now'}}};
   if(path==='/api/v1/artists/masterA/gallery')return {items:[{id:'img1',source_url:'https://www.last.fm/music/%2Ba/+images'}]};
   throw Error('Unexpected or unapproved lookup '+path);
 };
 const b=await readBioSnapshot({base:'https://example.com',key:'private',name:'Alfakyun',masterArtistId:'masterA',request});
 assert.equal(b.status,'ok');assert.equal(b.merged,true);assert.equal(b.sections.tags.data[0].name,'utaite');assert.equal(b.gallery.length,1);
 assert.ok(calls.every(p=>!p.includes('?query=')));
});
