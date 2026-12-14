import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import * as fsNative from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createCoverCache} from '../docker/cover-cache.mjs';
import {automaticMusicScanEnabled} from '../docker/scanner-policy.mjs';

const source=readFileSync(new URL('../docker/gateway.mjs',import.meta.url),'utf8');

// Default MUST be safe for ZimaOS: an existing cached library is immediately
// playable, and the gateway must not schedule another scan automatically.
test('startup and periodic scanning are opt-in, while manual refresh remains available',()=>{
 assert.equal(automaticMusicScanEnabled(undefined),false);
 assert.equal(automaticMusicScanEnabled(''),false);
 assert.equal(automaticMusicScanEnabled('0'),false);
 assert.equal(automaticMusicScanEnabled('true'),false);
 assert.equal(automaticMusicScanEnabled('1'),true);
 assert.match(source,/const autoScanEnabled=automaticMusicScanEnabled\(process\.env\.WASP_MUSIC_AUTO_SCAN\)/);
 assert.match(source,/if\(autoScanEnabled\)\{[^}]*setTimeout\(\(\)=>void scan\(\),7000\);[^}]*setInterval\(\(\)=>void scan\(\),scanInterval\)/s);
 assert.doesNotMatch(source,/^setTimeout\(scan,7000\);setInterval\(scan,scanInterval\);/m);
 assert.match(source,/void scan\(folder\);/); // admin manual Refresh
 assert.match(source,/if\(autoScanEnabled\)\{\s*setInterval\(pollHashRequest,12000\)/);
 assert.match(source,/await restorePlaybackOnStartup\(\)/);
 assert.ok(source.indexOf('await restorePlaybackOnStartup()')<source.indexOf('server.listen('));
});

test('artwork cache has a hard byte budget and evicts least recently used item',()=>{
 const cache=createCoverCache({maxBytes:10});
 cache.set('a',{data:Buffer.alloc(4),type:'image/jpeg'});
 cache.set('b',{data:Buffer.alloc(4),type:'image/jpeg'});
 assert.equal(cache.bytes,8);
 assert.ok(cache.get('a')); // a becomes most recently used
 cache.set('c',{data:Buffer.alloc(4),type:'image/jpeg'});
 assert.equal(cache.has('a'),true);
 assert.equal(cache.has('b'),false);
 assert.equal(cache.has('c'),true);
 assert.equal(cache.bytes,8);
 cache.set('too-large',{data:Buffer.alloc(11),type:'image/jpeg'});
 assert.equal(cache.has('too-large'),false);
 assert.ok(cache.bytes<=cache.maxBytes);
 cache.set('a',{data:Buffer.alloc(6),type:'image/png'});
 assert.equal(cache.bytes,10);
 cache.delete('c');
 assert.equal(cache.bytes,6);
 cache.clear();
 assert.equal(cache.size,0);
 assert.equal(cache.bytes,0);
 assert.throws(()=>createCoverCache({maxBytes:-1}),RangeError);
});

test('scanner records embedded artwork without storing its bytes in RAM',async()=>{
 const start=source.indexOf('async function walk(');
 const end=source.indexOf('let scanning=false;',start);
 assert.ok(start>0&&end>start);
 const factory=new Function('fs','path','fileId','supported','catalogue','persisted','unchanged','parseFile','picardFromFile','covers',source.slice(start,end)+'\nreturn walk;');
 const cache=createCoverCache({maxBytes:16});
 const dir=mkdtempSync(path.join(tmpdir(),'wasp1892a-'));
 try{
  const file=path.join(dir,'fresh.mp3');writeFileSync(file,'fake-audio');
  const walk=factory(fsNative,path,p=>'folder-'+crypto.createHash('sha1').update(p).digest('hex'),/\.mp3$/i,new Map(),{tracks:new Map()},()=>false,
   async()=>({common:{picture:[{type:'Cover (front)',format:'image/jpeg',data:Buffer.alloc(8)}],title:'Fresh',artist:'Artist',album:'Album'},format:{duration:2}}),
   async()=>({}),cache);
  const found=new Map();await walk(dir,found,false);
  assert.equal(found.size,1);
  assert.equal([...found.values()][0].hasCover,true);
  assert.equal(cache.size,0,'the indexer must never hold embedded image buffers after scanning');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
