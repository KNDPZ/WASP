// v18.9.2 — restore the database-acknowledged playback cache immediately.
// The disk is authoritative: cached tracks must be within configured roots,
// have server-derived IDs and resolve to regular files under the same roots.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {trackInMusicRoot} from './music-folders.mjs';

export function validCachedTrack(t,roots){
 if(!t||typeof t.path!=='string'||typeof t.id!=='string'||!/^folder-[a-f0-9]{40}$/.test(t.id))return false;
 if(!path.posix.isAbsolute(t.path)||path.posix.normalize(t.path)!==t.path)return false;
 if(!Number.isFinite(t.size)||t.size<0||!Number.isFinite(t.mtime))return false;
 if(!roots.some(root=>trackInMusicRoot(t.path,root)))return false;
 return t.id==='folder-'+crypto.createHash('sha1').update(t.path).digest('hex');
}
export function restoreCachedTracks(tracks,verifiedRoots){
 const restored=new Map();
 for(const [id,t] of tracks){
  if(id===t?.id&&validCachedTrack(t,verifiedRoots))restored.set(id,t);
 }
 return restored;
}
export async function verifyPlaybackSource(t,roots,{fsApi=fs}={}){
 if(!validCachedTrack(t,roots))return null;
 const root=roots.find(r=>trackInMusicRoot(t.path,r));
 try{
  const [r,real,st]=await Promise.all([fsApi.realpath(root),fsApi.realpath(t.path),fsApi.lstat(t.path)]);
  if(!st.isFile()||st.isSymbolicLink()||!trackInMusicRoot(real,r))return null;
  // An existing path can move between storage branches or be retagged;
  // use the live file size to preserve correct HTTP Range responses.
  return {...t,size:st.size,mtime:st.mtimeMs};
 }catch{return null;}
}
