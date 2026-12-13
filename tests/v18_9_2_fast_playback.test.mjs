import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,symlinkSync,rmSync,readFileSync} from 'node:fs';
import * as fsNative from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {validCachedTrack,restoreCachedTracks,verifyPlaybackSource} from '../docker/playback-index.mjs';
const idFor=p=>'folder-'+crypto.createHash('sha1').update(p).digest('hex');
function track(p,{size=6,mtime=1}={}){return {id:idFor(p),path:p,size,mtime,tagVersion:2,title:path.basename(p)};}

test('cached playback restores approved roots only, never maps /music2 to /music',()=>{
 const m=new Map();
 for(const p of ['/music/song.mp3','/music2/a.mp3','/music3/b.mp3','/music4/empty.mp3']){
  const t=track(p);m.set(t.id,t);
 }
 const invalid=track('/etc/passwd');m.set(invalid.id,invalid);
 const forged={...track('/music2/forged.mp3'),id:idFor('/music2/different.mp3')};m.set(forged.id,forged);
 const restored=restoreCachedTracks(m,['/music2','/music3']);
 assert.equal(restored.size,2);
 assert.equal([...restored.values()].some(t=>t.path.startsWith('/music/')),false);
 assert.equal([...restored.values()].some(t=>t.path.startsWith('/music4/')),false);
 assert.equal(validCachedTrack(track('/music2/foo.mp3'),['/music']),false);
 assert.equal(validCachedTrack(track('/music2/foo.mp3'),['/music2']),true);
});

test('cached playback checks real files and rejects deleted, symlinked or escaping sources on Windows and Linux',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'wasp1892-'));
 const root=path.join(dir,'music2'),outside=path.join(dir,'private');
 // Docker's production paths are POSIX (/music2/...), even when these tests
 // execute on a Windows developer machine. Map POSIX paths to host temp files
 // at the injected filesystem boundary, not in the security code under test.
 const virtualToDisk=p=>path.join(dir,...p.split('/').filter(Boolean));
 const diskToVirtual=p=>'/'+path.relative(dir,p).split(path.sep).join('/');
 const fsApi={
  realpath:async p=>diskToVirtual(await fsPromises.realpath(virtualToDisk(p))),
  lstat:async p=>fsPromises.lstat(virtualToDisk(p))
 };
 try{
  mkdirSync(root);mkdirSync(outside);
  writeFileSync(path.join(root,'song.mp3'),'audio!');
  const verified=await verifyPlaybackSource(track('/music2/song.mp3',{size:1}),['/music2'],{fsApi});
  assert.equal(verified?.size,6,'live file size used for HTTP Range even if stale cache differed');
  assert.equal(await verifyPlaybackSource(track('/music2/missing.mp3'),['/music2'],{fsApi}),null);
  writeFileSync(path.join(outside,'secret'),'secret');
  const symlink=path.join(root,'link.mp3');
  try{
   symlinkSync(path.join(outside,'secret'),symlink);
   assert.equal(await verifyPlaybackSource(track('/music2/link.mp3'),['/music2'],{fsApi}),null);
  }catch(e){
   // Windows may deny file symlink creation without Developer Mode or privilege.
   if(!['EPERM','EACCES','ENOTSUP'].includes(e.code))throw e;
  }
  // Deterministic path-escape test, even when creating symlinks is forbidden.
  const escapeFs={
   realpath:async p=>p==='/music2'?'/music2':'/private/secret',
   lstat:async()=>({isFile:()=>true,isSymbolicLink:()=>false,size:6,mtimeMs:1})
  };
  assert.equal(await verifyPlaybackSource(track('/music2/redirect.mp3'),['/music2'],{fsApi:escapeFs}),null);
  assert.equal(validCachedTrack(track('/music2/../private/secret'),['/music2']),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('scanner walks unchanged cached files without parsing tags or failing in its progress callback',async()=>{
 const source=readFileSync(new URL('../docker/gateway.mjs',import.meta.url),'utf8');
 const start=source.indexOf('async function walk(');
 const end=source.indexOf('let scanning=false;',start);
 assert.ok(start>=0&&end>start,'walk source available');
 const walkCode=source.slice(start,end);
 const temp=mkdtempSync(path.join(tmpdir(),'wasp-walk-'));
 try{
  const filename=path.join(temp,'unchanged.mp3');writeFileSync(filename,'audio!');
  const stat=fsNative.statSync(filename);
  const saved={...track(filename,{size:stat.size,mtime:stat.mtimeMs}),tagVersion:2};
  const persisted={tracks:new Map([[saved.id,saved]])};
  const factory=new Function('fs','path','fileId','supported','catalogue','persisted','unchanged','parseFile','picardFromFile','covers',
    walkCode+'\nreturn walk;');
  const walk=factory(fsNative,path,idFor,/\.(mp3|flac|m4a|mp4|ogg|opus|wav|aac)$/i,
    new Map(),persisted,(old,st)=>old?.size===st.size&&old?.mtime===st.mtimeMs,
    async()=>{throw Error('Unchanged file should not re-read tags');},
    async()=>({}),new Map());
  const found=new Map(),progress=[];
  await walk(temp,found,false,t=>progress.push(t?.id));
  assert.equal(found.size,1,'unchanged file reused from cache');
  assert.deepEqual(progress,[saved.id],'progress callback receives the track ID');
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('scanner resumes cached playback before serving requests and completes roots independently',()=>{
 const source=readFileSync(new URL('../docker/gateway.mjs',import.meta.url),'utf8');
 assert.match(source,/await restorePlaybackOnStartup\(\)/);
 assert.ok(source.indexOf('await restorePlaybackOnStartup()')<source.indexOf('server.listen('));
 assert.match(source,/const prioritized=\[\.\.\.roots\]\.sort/);
 assert.match(source,/const rootFound=new Map\(\)/);
 assert.match(source,/folderProgress\.set\(root,\{state:'complete'/);
 assert.match(source,/await saveFileIndex\(cacheFile,next,persisted\.token\)/);
 assert.match(source,/const playable=await verifyPlaybackSource\(t,activeRoots\(\)\)/);
 assert.match(source,/if\(!pool\.ok\)\{res\.writeHead\(503/);
});
