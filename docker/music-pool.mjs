// v18.9.1: explicitly opt-in, fail-closed scan guard for a mergerfs-backed /music.
// Does not create/mount disks or alter media; Cloudflare is unaffected.
import fs from 'node:fs/promises';
const EXPECTED={'.wasp-pool-original':'WASP_POOL_ORIGINAL_v1', '.wasp-pool-archive':'WASP_POOL_ARCHIVE_v1'};
const decodeMountPath=s=>s.replace(/\\([0-7]{3})/g,(_m,x)=>String.fromCharCode(parseInt(x,8)));
export function mountedMergerfs(mountinfo,mountpoint='/music'){
  for(const line of String(mountinfo).split('\n')){
    const fields=line.trim().split(' '), sep=fields.indexOf('-');
    if(sep>=0 && decodeMountPath(fields[4]||'')===mountpoint){
      const fstype=fields[sep+1]||'';
      return fstype==='fuse.mergerfs' || fstype==='mergerfs';
    }
  }
  return false;
}
export async function checkMusicPool({enabled=process.env.WASP_MUSIC_POOL_REQUIRED==='1', fsApi=fs, root='/music'}={}){
  if(!enabled)return {ok:true,enabled:false};
  try{
    const mountinfo=await fsApi.readFile('/proc/self/mountinfo','utf8');
    if(!mountedMergerfs(mountinfo,root))return {ok:false,enabled:true,reason:'The /music bind is not backed by mergerfs. Refusing to scan a possibly empty pool.'};
    for(const [file,content] of Object.entries(EXPECTED)){
      const full=root+'/'+file, info=await fsApi.lstat(full);
      if(!info.isFile() || info.isSymbolicLink() || (await fsApi.readFile(full,'utf8')).trim()!==content){
        return {ok:false,enabled:true,reason:'The original or archive pool marker is missing or invalid. Refusing to scan.'};
      }
    }
    return {ok:true,enabled:true};
  }catch{return {ok:false,enabled:true,reason:'The /music pool or one of its source markers is unavailable. Refusing to scan.'};}
}
