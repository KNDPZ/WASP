import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,rename,stat,readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {tmpdir} from 'node:os';
import {createContentHashFallback,sha256File} from '../docker/content-hash-fallback.mjs';
import {automaticMusicScanEnabled} from '../docker/scanner-policy.mjs';

const folderId=p=>'folder-'+crypto.createHash('sha1').update(p).digest('hex');
const logger={info(){},warn(){},error(){}};
const source=readFileSync(new URL('../docker/gateway.mjs',import.meta.url),'utf8');
const makeTrack=async filename=>{const s=await stat(filename);return {id:folderId(filename),path:filename,size:s.size,mtime:s.mtimeMs};};
const verify=async track=>{try{const s=await stat(track.path);return {...track,size:s.size,mtime:s.mtimeMs};}catch{return null;}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await sleep(20);}throw Error('hash queue did not settle');}

async function fixture(fn){
 const dir=await mkdtemp(path.join(tmpdir(),'wasp1893-'));
 try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}
}

test('automatic startup and scheduled scans are enabled again by default',()=>{
 assert.equal(automaticMusicScanEnabled(undefined),true);
 assert.equal(automaticMusicScanEnabled('0'),false);
 assert.match(source,/setTimeout\(\(\)=>void scan\(\),7000\)/);
 assert.match(source,/setInterval\(\(\)=>void scan\(\),scanInterval\)/);
});

test('moved exact-byte song resolves old ID to a newly scanned ID, persists across restart',async()=>fixture(async dir=>{
 const root=path.join(dir,'music');await (await import('node:fs/promises')).mkdir(root);
 const oldPath=path.join(root,'old.mp3'),newPath=path.join(root,'new.mp3');
 await writeFile(oldPath,Buffer.from('fake mp3 identity 123456789'));
 const old=await makeTrack(oldPath),file=path.join(dir,'ledger.json');
 const a=createContentHashFallback({filename:file,delayMs:0,checkpointEvery:1,logger});
 await a.load();a.reconcileRoot(root,[old]);await a.enqueue([old],{verify});await until(()=>!a.stats().hashing);
 const originalHash=a.getRecord(old.id).sha256;assert.equal(originalHash,await sha256File(oldPath));
 await rename(oldPath,newPath);
 const current=await makeTrack(newPath),catalogue=new Map([[current.id,current]]);
 a.reconcileRoot(root,[current]);await a.enqueue([current],{verify});await until(()=>!a.stats().hashing);
 assert.equal(a.getRecord(old.id).live,false);
 const resolved=await a.resolve(old.id,{catalogue,verify});
 assert.equal(resolved?.id,current.id);assert.equal(resolved?.match,'full');
 assert.equal(resolved?.track.path,newPath);
 await a.save();
 const b=createContentHashFallback({filename:file,delayMs:0,logger});await b.load();b.restoreLive(catalogue);
 assert.equal((await b.resolve(old.id,{catalogue,verify}))?.id,current.id);
}));

test('different bytes are never matched, even for matching names and sizes',async()=>fixture(async dir=>{
 const root=path.join(dir,'music');await (await import('node:fs/promises')).mkdir(root);
 const oldPath=path.join(root,'old.mp3'),newPath=path.join(root,'new.mp3');
 await writeFile(oldPath,'ABCDEFG');
 const old=await makeTrack(oldPath),file=path.join(dir,'ledger.json');
 const a=createContentHashFallback({filename:file,checkpointEvery:1,delayMs:0,logger});await a.load();
 a.reconcileRoot(root,[old]);await a.enqueue([old],{verify});await until(()=>!a.stats().hashing);
 await rename(oldPath,newPath);await writeFile(newPath,'UVWXYZZ');
 const next=await makeTrack(newPath),catalogue=new Map([[next.id,next]]);
 a.reconcileRoot(root,[next]);await a.enqueue([next],{verify});await until(()=>!a.stats().hashing);
 assert.equal(await a.resolve(old.id,{catalogue,verify}),null);
 assert.equal(await a.resolve('folder-'+'0'.repeat(40),{catalogue,verify}),null);
}));

test('legacy SHA256 fingerprint can be imported to repair an old ID missing from the playback cache',async()=>fixture(async dir=>{
 const root=path.join(dir,'music');await (await import('node:fs/promises')).mkdir(root);
 const now=path.join(root,'current.mp3');await writeFile(now,'unchanged song');
 const track=await makeTrack(now),sha=await sha256File(now),oldId='folder-'+crypto.createHash('sha1').update('/music/old.mp3').digest('hex');
 const a=createContentHashFallback({filename:path.join(dir,'ledger.json'),delayMs:0,logger});await a.load();
 assert.equal(a.importLegacy([{track_id:oldId,sha256:sha,size:track.size,mtime_ms:1}],new Map()),1);
 a.reconcileRoot(root,[track]);await a.enqueue([track],{verify});await until(()=>!a.stats().hashing);
 assert.equal((await a.resolve(oldId,{catalogue:new Map([[track.id,track]]),verify}))?.id,track.id);
}));

test('retagged MP3 can be matched by saved audio-payload fingerprint',async()=>fixture(async dir=>{
 const root=path.join(dir,'music');await (await import('node:fs/promises')).mkdir(root);
 const oldPath=path.join(root,'old.mp3'),newPath=path.join(root,'new.mp3');
 const audio=Buffer.from('AUDIO BYTES UNCHANGED');
 await writeFile(oldPath,Buffer.concat([Buffer.from('old-tags'),audio]));
 const payload=async file=>{const b=await readFile(file);return crypto.createHash('sha256').update(b.subarray(8)).digest('hex');};
 const a=createContentHashFallback({filename:path.join(dir,'ledger.json'),payloadHasher:payload,delayMs:0,logger});await a.load();
 const old=await makeTrack(oldPath);a.reconcileRoot(root,[old]);await a.enqueue([old],{verify});await until(()=>!a.stats().hashing);
 await rename(oldPath,newPath);await writeFile(newPath,Buffer.concat([Buffer.from('new-tags'),audio]));
 const next=await makeTrack(newPath);a.reconcileRoot(root,[next]);await a.enqueue([next],{verify});await until(()=>!a.stats().hashing);
 const result=await a.resolve(old.id,{catalogue:new Map([[next.id,next]]),verify});
 assert.equal(result?.id,next.id);assert.equal(result?.match,'audio');
}));

test('playback route checks both requested ID and replacement ID before streaming',()=>{
 const audio=source.slice(source.indexOf("if(u.pathname.startsWith('/audio/folder-')){"),source.indexOf("if(u.pathname==='/art/track'"));
 assert.match(audio,/hashes\.resolve\(id,\{catalogue,verify:verifyHashCandidate\}\)/);
 assert.match(audio,/new Set\(\[id,effectiveId\]\)/);
 assert.match(audio,/streamFile\(req,res,playable/);
 assert.match(audio,/x-wasp-hash-fallback/);
});
