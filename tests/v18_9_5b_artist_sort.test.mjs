import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sortArtistEntries} from '../public/artists-sort.mjs';
const artists=[
 {name:'Zed',songs:10},{name:'Artist A',songs:10},{name:'Artist B',songs:10},
 {name:'Delta',songs:5},{name:'Alpha',songs:1},{name:'Beta',songs:1},{name:'Zero',songs:0}
];
const names=arr=>arr.map(x=>x.name);
test('default Name is alphabetical',()=>assert.deepEqual(names(sortArtistEntries(artists)),['Alpha','Artist A','Artist B','Beta','Delta','Zed','Zero']));
test('reverse Name is Z-A',()=>assert.deepEqual(names(sortArtistEntries(artists,{mode:'name',reverse:true})),['Zero','Zed','Delta','Beta','Artist B','Artist A','Alpha']));
test('Songs descending counts with ascending alphabetical ties',()=>assert.deepEqual(names(sortArtistEntries(artists,{mode:'songs'})),['Artist A','Artist B','Zed','Delta','Alpha','Beta','Zero']));
test('Songs ascending counts with descending alphabetical ties',()=>assert.deepEqual(names(sortArtistEntries(artists,{mode:'songs',reverse:true})),['Zero','Beta','Alpha','Delta','Zed','Artist B','Artist A']));
test('Sort does not mutate source index',()=>{const a=[...artists];sortArtistEntries(a,{mode:'songs'});assert.deepEqual(a,artists);});
test('Identical count is deterministically sorted regardless of incoming order',()=>{
 const reversed=[...artists].reverse();
 assert.deepEqual(names(sortArtistEntries(reversed,{mode:'songs'})),names(sortArtistEntries(artists,{mode:'songs'})));
});
