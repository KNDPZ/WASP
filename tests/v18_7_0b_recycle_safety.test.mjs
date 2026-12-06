import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {recycleStorageStatus,recycleStorageName,recycleWritableRoots,recycleFile,restoreFile,storedFilesPresent,initializeRecycleStorage} from '../docker/recycle-bin.mjs';
import {readRecycleItems,ensureRecycleSchema,recycleEnabled} from '../src/recycle-bin.js';
import {DatabaseSync} from 'node:sqlite';
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
async function tempFixture(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wasp-recycle-test-'));
 const music=path.join(dir,'music2'),bin=path.join(dir,'recycle');
 await fs.mkdir(music);await fs.mkdir(bin);
 const original=path.join(music,'Song.mp3'),master=path.join(music,'Master.mp3'),audio=Buffer.from('Example audio bytes '.repeat(2000));
 await fs.writeFile(original,audio);await fs.writeFile(master,audio);
 const id=crypto.randomUUID(),sha=digest(audio),size=audio.length;
 await initializeRecycleStorage({configured:true,root:bin});
 const opts={configured:true,root:bin,roots:[music],readableRoots:[music]};
 return {dir,music,bin,original,master,id,sha,size,opts,cleanup:()=>fs.rm(dir,{recursive:true,force:true})};
}
test('recycle is opt-in, source authorizations exclude untrusted directories',async()=>{
 assert.deepEqual(recycleWritableRoots('/music,/music2,/root,/music2,/music3/subfolder'),['/music','/music2']);
 assert.equal((await recycleStorageStatus()).ready,false);
 const f=await tempFixture();try{
  const b={id:f.id,full:f.original,sha:f.sha,size:f.size,masterFull:f.master};
  await assert.rejects(recycleFile(b,{...f.opts,configured:false}),/Set WASP_RECYCLE_FOLDER/);
  await assert.rejects(recycleFile(b,{...f.opts,roots:[f.bin]}),/not explicitly authorized/);
  await assert.rejects(recycleFile({...b,masterFull:''},f.opts),/Master/);
  assert.ok((await fs.stat(f.original)).isFile());
 }finally{await f.cleanup();}
});
test('recycle copies, verifies SHA, removes source only after safe transfer, then restores original bytes',async()=>{
 const f=await tempFixture();try{
  const name=recycleStorageName(f.id,f.original);
  const move=await recycleFile({id:f.id,full:f.original,sha:f.sha,size:f.size,masterFull:f.master},f.opts);
  assert.equal(move.name,name);
  await assert.rejects(fs.stat(f.original),{code:'ENOENT'});
  assert.equal(digest(await fs.readFile(path.join(f.bin,'items',name))),f.sha);
  assert.ok((await fs.stat(f.master)).isFile(),'master survives');
  assert.deepEqual((await storedFilesPresent([{id:f.id,name,original_path:f.original,size:f.size}],{configured:true,root:f.bin})).present,[f.id]);
  await fs.writeFile(f.original,Buffer.from('New file at that path'));
  await assert.rejects(restoreFile({id:f.id,name,original:f.original,sha:f.sha,size:f.size},f.opts),/already occupied/);
  assert.equal((await fs.readFile(f.original)).toString(),'New file at that path');
  await fs.unlink(f.original);
  await restoreFile({id:f.id,name,original:f.original,sha:f.sha,size:f.size},f.opts);
  assert.equal(digest(await fs.readFile(f.original)),f.sha);
  assert.ok((await fs.stat(f.master)).isFile());
  const remain=await storedFilesPresent([{id:f.id,name,original_path:f.original,size:f.size}],{configured:true,root:f.bin});
  assert.deepEqual(remain.present,[]);
 }finally{await f.cleanup();}
});
test('changed source file, wrong checksum and symlink are rejected without deletion',async()=>{
 const f=await tempFixture();try{
  const b={id:f.id,full:f.original,sha:f.sha,size:f.size,masterFull:f.master};
  await assert.rejects(recycleFile({...b,sha:'e'.repeat(64)},f.opts),/SHA-256/);
  await fs.unlink(f.original);await fs.symlink(f.master,f.original);
  await assert.rejects(recycleFile(b,f.opts),/regular audio file|not a regular|has changed size/);
  assert.ok((await fs.stat(f.master)).isFile());
 }finally{await f.cleanup();}
});
test('journal includes only WASP recorded, moved items, with latest-first and reversible sorts',async()=>{
 const sql=new DatabaseSync(':memory:');
 class Q {constructor(s,a=[]){this.s=s;this.a=a}bind(...a){return new Q(this.s,a)}async first(){return sql.prepare(this.s).get(...this.a)||null}async all(){return {results:sql.prepare(this.s).all(...this.a)}}async run(){return sql.prepare(this.s).run(...this.a)}}
 const db={prepare:s=>new Q(s)};
 sql.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT)');
 await ensureRecycleSchema(db);assert.equal(await recycleEnabled(db),false);
 sql.prepare("INSERT INTO duplicate_recycle_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(crypto.randomUUID(),'folder-abc','folder-def','a'.repeat(64),50,'Alpha','Band','/music2/a.mp3','key1.mp3',100,100,'recycled');
 sql.prepare("INSERT INTO duplicate_recycle_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(crypto.randomUUID(),'folder-abd','folder-def','a'.repeat(64),70,'Zulu','Band','/music2/z.mp3','key2.mp3',200,200,'recycled');
 sql.prepare("INSERT INTO duplicate_recycle_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(crypto.randomUUID(),'folder-abe','folder-def','a'.repeat(64),80,'Invisible','Band','/music2/i.mp3','key3.mp3',300,300,'missing');
 assert.deepEqual((await readRecycleItems(db)).items.map(x=>x.title),['Zulu','Alpha']);
 assert.deepEqual((await readRecycleItems(db,{sort:'title',direction:'asc'})).items.map(x=>x.title),['Alpha','Zulu']);
 assert.deepEqual((await readRecycleItems(db,{sort:'size',direction:'asc'})).items.map(x=>x.size),[50,70]);
});
