import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePollenGroups} from '../src/pollen-merge.js';
import {artistMergeLookup,mergedCreditNames,groupsForArtist} from '../public/artist-merges.mjs';
import {linkedArtistGallery} from '../src/bioscrapper-integration.js';

test('single unseparated collaboration credit may belong to two approved masters without track modification',()=>{
 const groups=normalizePollenGroups([
   {master_artist_id:'wasp_one',manual:true,master_name:'Taylor Swift',primary_wasp_name:'Taylor Swift',wasp_aliases:['Taylor Swift','Taylor Swift & Keith Urban']},
   {master_artist_id:'wasp_two',manual:true,master_name:'Keith Urban',primary_wasp_name:'Keith Urban',wasp_aliases:['Keith Urban','Taylor Swift & Keith Urban']}
 ],{allowCustom:true});
 const t={id:'song-1',artist:'Taylor Swift & Keith Urban',artists:['Taylor Swift & Keith Urban']};
 const idx=artistMergeLookup(groups);
 assert.deepEqual(mergedCreditNames(t,x=>x.artists,idx),['Taylor Swift','Keith Urban']);
 assert.equal(groupsForArtist(t.artist,idx).length,2);
 assert.equal(t.artist,'Taylor Swift & Keith Urban');
});
test('an ambiguous solo name cannot be silently claimed by two masters',()=>{
 assert.throws(()=>normalizePollenGroups([
  {master_artist_id:'wasp_first',manual:true,master_name:'Kyla UK',primary_wasp_name:'Kyla UK',wasp_aliases:['Kyla']},
  {master_artist_id:'wasp_second',manual:true,master_name:'Kyla PH',primary_wasp_name:'Kyla PH',wasp_aliases:['Kyla']}
 ],{allowCustom:true}),/multiple/);
});
test('saved galleries are combined from distinct explicitly approved aliases without mixing ambiguous artists',async()=>{
 const request=async (_base,_key,path)=>{
   if(path.includes('query=')&&path.includes('Alias%20One'))return {items:[{id:'one',name:'Alias One',wasp_name:'Alias One'}]};
   if(path.includes('query=')&&path.includes('Alias%20Two'))return {items:[{id:'two',name:'Alias Two',wasp_name:'Alias Two'}]};
   if(path.includes('query=')&&path.includes('Kyla'))return {items:[{id:'uk',name:'Kyla'},{id:'ph',name:'Kyla'}]};
   if(path==='/api/v1/artists/one/gallery')return {items:[{id:'img1',source_url:'https://www.last.fm/photos/1'}]};
   if(path==='/api/v1/artists/two/gallery')return {items:[{id:'img2',source_url:'https://www.last.fm/photos/2'},{id:'img1',source_url:'https://www.last.fm/photos/1'}]};
   throw Error('Unexpected '+path);
 };
 const photos=await linkedArtistGallery({base:'https://pollen.example',key:'secret',aliases:['Alias One','Alias Two','Kyla'],request});
 assert.equal(photos.length,2);
 assert.deepEqual(photos.map(x=>x.artist_id),['one','two']);
 assert.ok(photos.every(x=>x.url.startsWith('/api/bioscrapper/photo?')));
});
