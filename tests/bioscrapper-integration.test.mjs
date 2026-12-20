import test from 'node:test';
import assert from 'node:assert/strict';
import {validBioBase,readBioSnapshot,rankedHIVETracks,asBioSections} from '../src/bioscrapper-integration.js';

test('accepts private LAN HTTP and HTTPS, rejects public plaintext and credential URLs',()=>{
 assert.equal(validBioBase('http://192.168.1.38:8787'),'http://192.168.1.38:8787');
 assert.equal(validBioBase('https://bioscrapper.example.com'),'https://bioscrapper.example.com');
 assert.throws(()=>validBioBase('http://bioscrapper.example.com'));
 assert.throws(()=>validBioBase('https://user:pw@bioscrapper.example.com'));
 assert.throws(()=>validBioBase('https://bioscrapper.example.com/private'));
});
test('refuses BioScrapper artist identity ambiguity rather than guessing',async()=>{
 const calls=[];const request=async(_base,_key,path)=>{
  calls.push(path);
  if(path.startsWith('/api/v1/artists?'))return {items:[{id:'artist-k',name:'Kyla',source_name:'Kyla',identity_status:'automatic'}]};
  if(path.endsWith('/identities'))return [{id:'british',label:'Kyla',disambiguation:'British UK funky'},{id:'filipino',label:'Kyla',disambiguation:'Filipino R&B'}];
  throw Error('Should not read gallery or metadata without identity choice');
 };
 const r=await readBioSnapshot({base:'https://example.com',key:'x',name:'Kyla',request});
 assert.equal(r.status,'ambiguous');assert.equal(r.identities.length,2);assert.equal(calls.length,2);
});
test('a chosen identity uses its own metadata and does not borrow ambiguous images',async()=>{
 const request=async(_base,_key,path)=>{
  if(path.startsWith('/api/v1/artists?'))return {items:[{id:'artist-k',name:'Kyla',source_name:'Kyla',identity_status:'automatic'}]};
  if(path.endsWith('/identities'))return [{id:'british',label:'Kyla',disambiguation:'British'},{id:'filipino',label:'Kyla',disambiguation:'Filipino'}];
  if(path.includes('/identities/british/information'))return {sections:{biography:{data:{summary:'British UK funky singer'},source_url:'https://example.com',fetched_at:'now'}}};
  throw Error('Unexpected request: '+path);
 };
 const r=await readBioSnapshot({base:'https://example.com',key:'x',name:'Kyla',identityId:'british',request});
 assert.equal(r.status,'ok');assert.equal(r.sections.biography.data.summary,'British UK funky singer');assert.equal(r.gallery.length,0);
});
test('never claim unavailable Last.fm recordings are playable and preserve HIVE counts',()=>{
 const tracks=[{id:'a',title:'Do You Mind',plays:17},{id:'b',title:'Because of You',plays:43}];
 const ordered=rankedHIVETracks(tracks,[{name:'Unknown song'},{name:'Do You Mind'},{name:'Because of You'}]);
 assert.deepEqual(ordered.map(x=>x.id),['a','b']);assert.equal(ordered[0].plays,17);
});
test('strips unknown metadata sections',()=>{
 const r=asBioSections({sections:{tags:{data:[{name:'rock'}]},internal:{api_key:'NO'}}});
 assert.deepEqual(Object.keys(r),['tags']);
});
