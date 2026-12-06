// v18.7.0b: Opt-in folder-only duplicate quarantine. No scanner root points here.
// All paths originate in the authenticated, indexed WASP catalogue. The browser
// never chooses a filesystem path for either recycling or recovery.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import {createReadStream} from 'node:fs';

export const RECYCLE_ROOT='/wasp-recycle';
const shaOK=x=>/^[a-f0-9]{64}$/.test(String(x||''));
const idOK=x=>/^[a-f0-9-]{36}$/.test(String(x||''));
const audioOK=x=>/\.(?:mp3|flac|m4a|mp4|ogg|opus|wav|aac)$/i.test(String(x||''));
export function recycleWritableRoots(raw=''){
  return [...new Set(String(raw||'').split(',').map(x=>x.trim()).filter(x=>/^\/(?:music\d*|dmx-(?:auto|manual))$/.test(x)))];
}
export function recycleStorageName(id,original){
  if(!idOK(id)||!audioOK(original))throw Error('Invalid recycle file identifier.');
  return id+path.extname(original).toLowerCase();
}
export async function recycleStorageStatus({configured=false,root=RECYCLE_ROOT,requireMarker=true}={}){
  if(!configured)return {ready:false,reason:'Set WASP_RECYCLE_FOLDER in the Portainer Stack before enabling recycling.'};
  try{
    const st=await fs.lstat(root);
    if(!st.isDirectory()||st.isSymbolicLink()||(await fs.realpath(root))!==root)
      throw Error('The recycle storage root must be a real directory, not a symlink.');
    await fs.access(root,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);
    let marker='';
    try{const markerPath=path.join(root,'.wasp-recycle-identity');
      const info=await fs.lstat(markerPath);
      if(!info.isFile()||info.isSymbolicLink())throw Error('Invalid recycle mount marker.');
      marker=(await fs.readFile(markerPath,'utf8')).trim();
      if(!idOK(marker))throw Error('Invalid recycle mount identity.');
    }catch(error){
      if(error.code!=='ENOENT')throw error;
      if(requireMarker)return {ready:false,uninitialized:true,reason:'Recycle storage is not initialized; enable it in the WASP admin page.'};
    }
    return {ready:true,mount:root,marker};
  }catch(error){return {ready:false,reason:'Recycle storage is unavailable or not writable: '+error.message.slice(0,100)};}
}
export async function initializeRecycleStorage({configured=false,root=RECYCLE_ROOT}={}){
  const before=await recycleStorageStatus({configured,root,requireMarker:false});
  if(!before.ready)throw Error(before.reason||'Recycle storage unavailable.');
  if(!before.marker){
    const mark=crypto.randomUUID(),file=path.join(root,'.wasp-recycle-identity');
    try{await fs.writeFile(file,mark+'\n',{flag:'wx',mode:0o600});}
    catch(error){if(error.code!=='EEXIST')throw error;}
  }
  const now=await recycleStorageStatus({configured,root});
  if(!now.ready)throw Error(now.reason||'Recycle mount identity could not be initialized.');
  return now;
}
async function digest(full){
  const h=crypto.createHash('sha256');
  for await(const b of createReadStream(full,{highWaterMark:1024*1024}))h.update(b);
  return h.digest('hex');
}
async function checkedFile(full,sha,size,allowedRoots){
  if(!shaOK(sha)||!Number.isSafeInteger(size)||size<1||!audioOK(full)||!path.isAbsolute(full))throw Error('Invalid audio-file verification request.');
  const root=allowedRoots.find(r=>full.startsWith(r+'/')&&full.indexOf('/../')<0&&full.indexOf('/./')<0);
  if(!root)throw Error('The source folder is not explicitly authorized for recycling or recovery.');
  const rootReal=await fs.realpath(root);
  if(rootReal!==root)throw Error('The music root cannot be a symlink.');
  const parent=path.dirname(full);
  if(await fs.realpath(parent)!==parent)throw Error('A source folder is a symlink.');
  const stat=await fs.lstat(full);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==size)throw Error('The indexed audio file is missing or has changed size.');
  if((await fs.realpath(full))!==full)throw Error('The audio file resolves outside its allowed folder.');
  if(await digest(full)!==sha)throw Error('SHA-256 does not match the latest indexed file. Run a new scan.');
  return {stat,root};
}
async function verifiedCopyWithoutOverwrite(source,dest,sha){
  const temp=dest+'.pending-'+crypto.randomUUID();
  try{
    await fs.copyFile(source,temp,fs.constants.COPYFILE_EXCL);
    if(await digest(temp)!==sha)throw Error('Copied audio failed SHA-256 verification. Source remains untouched.');
    const fd=await fs.open(temp,'r');try{await fd.sync();}finally{await fd.close();}
    // link() fails if destination exists, unlike rename() which can overwrite.
    await fs.link(temp,dest);
  }finally{await fs.rm(temp,{force:true}).catch(()=>{});}
}
let transferBusy=false;
export async function recycleFile({id,full,sha,size,masterFull='',uploadMaster=false},opts={}){
  if(transferBusy)throw Error('Another recycle or recover operation is running.');
  transferBusy=true;
  try{
    const configured=opts.configured===true,roots=opts.roots||recycleWritableRoots(opts.writableRoots);
    const status=await recycleStorageStatus({configured,root:opts.root||RECYCLE_ROOT});
    if(!status.ready)throw Error(status.reason);
    if(!idOK(id)||!shaOK(sha))throw Error('Invalid recycle request.');
    await checkedFile(full,sha,size,roots);
    if(!uploadMaster){
      // Master may remain in read-only /music, but must be SHA-verified now.
      if(!masterFull||masterFull===full)throw Error('A distinct verified Master is required.');
      await checkedFile(masterFull,sha,size,opts.readableRoots||['/music',...roots]);
    }
    const base=opts.root||RECYCLE_ROOT,items=path.join(base,'items');
    await fs.mkdir(items,{recursive:true,mode:0o700});
    if(await fs.realpath(items)!==items)throw Error('Recycle items path is a symlink.');
    const name=recycleStorageName(id,full),to=path.join(items,name);
    await verifiedCopyWithoutOverwrite(full,to,sha);
    try{
      // Verify the source a second time before unlinking the exact bytes.
      await checkedFile(full,sha,size,roots);
      await fs.unlink(full);
    }catch(error){await fs.rm(to,{force:true});throw error;}
    return {ok:true,name,original:full};
  }finally{transferBusy=false;}
}
export async function restoreFile({id,name,original,sha,size},opts={}){
  if(transferBusy)throw Error('Another recycle or recover operation is running.');
  transferBusy=true;
  try{
    const status=await recycleStorageStatus({configured:opts.configured===true,root:opts.root||RECYCLE_ROOT});
    if(!status.ready)throw Error(status.reason);
    if(!idOK(id)||recycleStorageName(id,original)!==name||!shaOK(sha)||!Number.isSafeInteger(size)||size<1)
      throw Error('Invalid stored recovery record.');
    const roots=opts.roots||recycleWritableRoots(opts.writableRoots);
    const root=roots.find(r=>original.startsWith(r+'/'));
    if(!root)throw Error('Authorize the original music mount as writable before restoring.');
    const bin=path.join(opts.root||RECYCLE_ROOT,'items',name);
    await checkedFile(bin,sha,size,[opts.root||RECYCLE_ROOT]);
    // Verify the destination directory exists and is not a symlink; never
    // overwrite a replacement recording someone added after recycling.
    const parent=path.dirname(original);
    if(await fs.realpath(root)!==root||await fs.realpath(parent)!==parent)throw Error('Original directory is missing or resolves through a symlink.');
    try{await fs.lstat(original);throw Error('Original path is already occupied. Recovery will not overwrite it.');}
    catch(e){if(e.code!=='ENOENT')throw e;}
    await verifiedCopyWithoutOverwrite(bin,original,sha);
    try{await checkedFile(original,sha,size,roots);await fs.unlink(bin);}
    catch(error){await fs.rm(original,{force:true});throw error;}
    return {ok:true,restored_path:original};
  }finally{transferBusy=false;}
}
export async function storedFilesPresent(records,{configured=false,root=RECYCLE_ROOT}={}){
  const status=await recycleStorageStatus({configured,root});
  if(!status.ready)return {ready:false,reason:status.reason,present:[]};
  const present=[];
  for(const item of records){
    if(!idOK(item.id)||!audioOK(item.original_path)||item.name!==recycleStorageName(item.id,item.original_path))continue;
    const full=path.join(root,'items',item.name);
    try{const st=await fs.lstat(full);if(st.isFile()&&!st.isSymbolicLink()&&st.size===Number(item.size))present.push(item.id);}catch{}
  }
  return {ready:true,marker:status.marker,present};
}
