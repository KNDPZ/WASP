import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extractCreditNames,mergeArtistSearchResults,creditKey} from '../src/artist-merge-search.js';

const example={local:[
 {artist:'Sabaton',artists:'["Sabaton"]',song_count:346},
 {artist:'Sabaton & Tina Guo',artists:'["Sabaton","Tina Guo"]',song_count:1},
 {artist:'Taylor Swift',song_count:193},
 {artist:'+α/あるふぁきゅん。',song_count:9}
],peer:[{artist:'Sabaton',song_count:13}],shards:[]};

test('artist search matches local and peer credits without duplicate artist cards',()=>{
 const found=mergeArtistSearchResults(example,'Sabaton');
 assert.equal(found[0].name,'Sabaton');
 assert.equal(found[0].local_songs,347);
 assert.equal(found[0].peer_songs,13);
 assert.ok(found.find(x=>x.name==='Sabaton & Tina Guo'));
});
test('artist search supports a distinct exact collaboration credit',()=>{
 const found=mergeArtistSearchResults(example,'Tina Guo');
 assert.ok(found.some(x=>x.name==='Sabaton & Tina Guo'));
 assert.ok(found.some(x=>x.name==='Tina Guo'));
});
test('Unicode alias is searchable without stripping non-English text',()=>{
 assert.equal(mergeArtistSearchResults(example,'あるふぁ')[0].name,'+α/あるふぁきゅん。');
 assert.equal(creditKey('＋Ａ'),' +a'.trim());
});
test('cached HIVE peer shards contribute existing artist credits without live requests',()=>{
 const found=mergeArtistSearchResults({shards:[{body:JSON.stringify([{title:'Test',artist:'Hachioji P'},{title:'Other',artists:['Miku','Hachioji P'],artist:'Miku & Hachioji P'}])}]},'Hachioji');
 assert.ok(found.some(x=>x.name==='Hachioji P'));
 assert.ok(found.some(x=>x.name==='Miku & Hachioji P'));
});
test('artist results are bounded and ignore titles with no matching artist name',()=>{
 assert.deepEqual(mergeArtistSearchResults({local:[{artist:'Kyla',title:'SABATON'}]},'sabaton'),[]);
 assert.equal(mergeArtistSearchResults({local:Array.from({length:100},(_,i)=>({artist:`Artist ${i}`}))},'artist',8).length,8);
});
test('invalid and duplicate artist-credit data is handled safely',()=>{
 assert.deepEqual(extractCreditNames({artist:'Leo',artists:'{"bad":"format"}'}),['Leo']);
 assert.deepEqual(extractCreditNames({artist:'Kyla',artists:'["Kyla","Kyla"]'}),['Kyla']);
});
test('merge management is isolated under #merge and server search remains admin only',()=>{
 const html=readFileSync(new URL('../public/admin.html',import.meta.url),'utf8');
 const admin=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
 const server=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
 assert.ok(html.includes('id="s-merge"'));
 assert.ok(html.includes('id="pollenArtistSearch"'));
 assert.ok(admin.includes('merge: "Artist Merge Manager"'));
 assert.ok(admin.includes('/api/bioscrapper/admin/artist-search?q='));
 assert.ok(server.includes("const adminRoute=path.startsWith('/api/bioscrapper/admin')"));
 assert.ok(server.includes("if(adminRoute && (await sessionInfo(req,env))?.role!=='admin')"));
 assert.ok(server.includes("if(path==='/api/bioscrapper/admin/artist-search' && m==='GET')"));
});
