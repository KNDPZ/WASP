// v18.9.3 — content-verified local audio fallback for moved folder tracks.
// The hash ledger is separate from the folder metadata index: old IDs and
// hashes survive rescans, missing drives, path moves and catalogue pruning.
// Everything stays in the existing, private, persistent Docker state volume.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const idPattern=/^folder-[a-f0-9]{40}$/;
const hashPattern=/^[a-f0-9]{64}$/;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function sha256File(filename){
 const h=crypto.createHash('sha256');
 for await(const chunk of fs.createReadStream(filename,{highWaterMark:256*1024}))h.update(chunk);
 return h.digest('hex');
}
function belongsToRoot(file,root){
 const relative=path.posix.relative(root,file);
 return relative!==''&&relative!=='.'&&relative!=='..'&&!relative.startsWith('../')&&!path.posix.isAbsolute(relative);
}
function validRecord(t){
 return !!t&&idPattern.test(t.id)&&hashPattern.test(t.sha256)&&
   typeof t.path==='string'&&path.posix.isAbsolute(t.path)&&path.posix.normalize(t.path)===t.path&&
   Number.isFinite(t.size)&&t.size>=0&&Number.isFinite(t.mtime)&&t.mtime>=0;
}
const sameFile=(r,t)=>r.path===t.path&&r.size===t.size&&Math.floor(r.mtime)===Math.floor(t.mtime);

export function createContentHashFallback({filename,hashFile=sha256File,payloadHasher=null,shouldPause=()=>false,checkpointEvery=1024,delayMs=25,logger=console}={}){
 if(!filename||!Number.isInteger(checkpointEvery)||checkpointEvery<1)throw new TypeError('Invalid content-hash index configuration');
 const records=new Map(),liveByHash=new Map(),queue=new Map();
 let running=false,saves=Promise.resolve(),hashed=0,failures=0,legacyImported=false;
 const keyAdd=(id,h)=>{if(!liveByHash.has(h))liveByHash.set(h,new Set());liveByHash.get(h).add(id);};
 const keyRemove=(id,h)=>{const s=liveByHash.get(h);if(s){s.delete(id);if(!s.size)liveByHash.delete(h);}};
 const indexRecord=(r)=>{if(r.live){keyAdd(r.id,'full:'+r.sha256);if(hashPattern.test(r.audioSha256||''))keyAdd(r.id,'audio:'+r.audioSha256);}};
 const deindexRecord=(r)=>{if(r?.live){keyRemove(r.id,'full:'+r.sha256);if(hashPattern.test(r.audioSha256||''))keyRemove(r.id,'audio:'+r.audioSha256);}};
 function upsert(t){
  if(!validRecord(t))return false;
  const prior=records.get(t.id);deindexRecord(prior);
  const previous=(prior?.sha256!==t.sha256?[prior?.sha256,...(prior?.previous||[])]:prior?.previous||[])
   .filter(h=>hashPattern.test(h)&&h!==t.sha256).slice(0,4);
  const priorAudio=prior?.audioSha256;
  const previousAudio=(priorAudio!==t.audioSha256?[priorAudio,...(prior?.previousAudio||[])]:prior?.previousAudio||[])
   .filter(h=>hashPattern.test(h)&&h!==t.audioSha256).slice(0,4);
  const next={...t,title:String(t.title??prior?.title??'').slice(0,200),artist:String(t.artist??prior?.artist??'').slice(0,200),previous:[...new Set(previous)],previousAudio:[...new Set(previousAudio)],live:!!t.live};
  records.set(t.id,next);indexRecord(next);return true;
 }
 async function load(){
  try{
   const raw=JSON.parse(await fsp.readFile(filename,'utf8'));
   if(raw.version!==1||!Array.isArray(raw.records))throw Error('unsupported format');
   legacyImported=raw.legacyImported===true;
   for(const r of raw.records){if(validRecord(r))upsert(r);}
   logger.info('WASP SHA-256 fallback ledger restored:',records.size,'historical identities');
  }catch(e){if(e.code!=='ENOENT')logger.warn('WASP SHA-256 ledger unavailable; starting empty:',e.message);}
  return records.size;
 }
 // Snapshot writes are serialized and atomically renamed. A process crash
 // never replaces a good snapshot with a half-written JSON document.
 function save(){
  const snapshot=JSON.stringify({version:1,legacyImported,records:[...records.values()]});
  const action=async()=>{
   await fsp.mkdir(path.dirname(filename),{recursive:true});
   const tmp=filename+'.'+process.pid+'.tmp';
   try{await fsp.writeFile(tmp,snapshot,{mode:0o600});await fsp.rename(tmp,filename);}
   finally{await fsp.unlink(tmp).catch(()=>{});}
  };
  saves=saves.then(action,action);return saves;
 }
 function importLegacy(rows,catalogue){
  let imported=0;
  for(const item of rows||[]){
   const id=item?.track_id,sha256=item?.sha256;
   if(!idPattern.test(id||'')||!hashPattern.test(sha256||'')||records.has(id))continue;
   const track=catalogue.get(id);
   const size=Number(item.size),mtime=Number(item.mtime_ms);
   if(!Number.isFinite(size)||size<0||!Number.isFinite(mtime)||mtime<0)continue;
   // Imported history is NOT considered a live playback path until a scanner
   // has verified its current disk location and metadata.
   if(upsert({id,sha256,path:track?.path||'/music/_historical/'+id,title:track?.title||'',artist:track?.artist||'',size,mtime,live:!!track&&track.size===size&&Math.floor(track.mtime)===Math.floor(mtime)}))imported++;
  }
  return imported;
 }
 function restoreLive(catalogue){
  for(const r of records.values()){
   const t=catalogue.get(r.id);
   if(r.live&&!t){deindexRecord(r);r.live=false;continue;}
   if(t&&!sameFile(r,t)){deindexRecord(r);r.live=false;continue;}
   if(t&&!r.live){r.live=true;indexRecord(r);}
  }
 }
 function reconcileRoot(root,tracks){
  const seen=new Set();
  for(const track of tracks){
   seen.add(track.id);
   const r=records.get(track.id);
   if(!r)continue;
   if(!sameFile(r,track)){deindexRecord(r);r.live=false;}
   else if(!r.live){r.live=true;indexRecord(r);}
  }
  for(const r of records.values()){
   if(r.live&&belongsToRoot(r.path,root)&&!seen.has(r.id)){deindexRecord(r);r.live=false;}
  }
 }
 async function enqueue(tracks,{verify}={}){
  for(const t of tracks){
   if(!idPattern.test(t?.id||''))continue;
   const r=records.get(t.id);
   if(r?.live&&sameFile(r,t))continue;
   queue.set(t.id,t);
  }
  if(!running&&queue.size){void drain(verify);}
 }
 async function drain(verify){
  if(running)return;
  running=true;let completed=0;
  try{
   while(queue.size){
    while(shouldPause())await pause(500);
    const [id,track]=queue.entries().next().value;
    queue.delete(id);
    try{
     // Verify the actual disk file and mount boundaries immediately before
     // hashing; only trusted scanner-created folder identities are admitted.
     const playable=verify?await verify(track):null;
     if(!playable||playable.size!==track.size||Math.floor(playable.mtime)!==Math.floor(track.mtime))continue;
     const sha256=await hashFile(playable.path);
     const audioSha256=payloadHasher&&/\.mp3$/i.test(playable.path)?await payloadHasher(playable.path,playable.size):undefined;
     const after=verify?await verify(track):null;
     if(!after||after.size!==playable.size||Math.floor(after.mtime)!==Math.floor(playable.mtime))continue;
     upsert({id,path:track.path,title:track.title,artist:track.artist,sha256,audioSha256,size:playable.size,mtime:playable.mtime,live:true});
     hashed++;completed++;
     if(completed%checkpointEvery===0){
      await save();
      logger.info('WASP SHA-256 fallback: hashed',hashed,'tracks; remaining',queue.size);
     }
    }catch(e){failures++;logger.warn('WASP SHA-256 background hash skipped:',e.code||e.message);}
    if(delayMs)await pause(delayMs);
   }
  }finally{
   if(completed)await save().catch(e=>logger.error('WASP SHA-256 ledger write failed:',e.message));
   running=false;
   if(queue.size)void drain(verify);
   else if(completed)logger.info('WASP SHA-256 background hashing checkpoint:',hashed,'files hashed since startup');
  }
 }
 function expectedHashes(id){
  const r=records.get(id);
  return r?[...[r.sha256,...r.previous].filter(h=>hashPattern.test(h)).map(h=>'full:'+h),
   ...[r.audioSha256,...(r.previousAudio||[])].filter(h=>hashPattern.test(h)).map(h=>'audio:'+h)]:[];
 }
 // Compare the requested old identity to verified *currently scanned* files;
 // never infer equivalence from title, artist, size or filename alone.
 async function resolve(oldId,{catalogue,verify}={}){
  if(!idPattern.test(oldId||'')||!catalogue||typeof verify!=='function')return null;
  for(const expected of expectedHashes(oldId)){
   const possible=liveByHash.get(expected);
   if(!possible)continue;
   for(const id of possible){
    if(id===oldId)continue;
    const track=catalogue.get(id),record=records.get(id);
    if(!track||!record?.live||!sameFile(record,track))continue;
    const playable=await verify(track);
    if(!playable||!sameFile(record,playable))continue;
    try{
     const [kind,hash]=expected.split(':');
     const actual=kind==='audio'&&payloadHasher&&/\.mp3$/i.test(playable.path)
      ?await payloadHasher(playable.path,playable.size):await hashFile(playable.path);
     if(actual===hash)return {id,track:playable,sha256:hash,match:kind};
    }catch{}
   }
  }
  return null;
 }
 function sourceChanged(id,playable){
  const record=records.get(id);
  return !!record&&(!sameFile(record,playable));
 }
 return {load,save,importLegacy,restoreLive,reconcileRoot,enqueue,resolve,sourceChanged,
  legacyImportCompleted:()=>legacyImported,markLegacyImportCompleted:()=>{legacyImported=true;},
  stats:()=>({known:records.size,live:[...records.values()].filter(x=>x.live).length,queued:queue.size,hashing:running,hashed,failures}),
  // Exposed for focused tests only; never used to accept client-supplied IDs.
  getRecord:id=>records.get(id)};
}
