import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {statfs} from 'node:fs/promises';
const run=promisify(execFile);
const root='/app/.wrangler/state';
const locations={cache:'v3/cache',traces:'v3/observability',catalogue:'v3/d1',objects:'v3/r2',offline:'hive-offline'};
let pending, snapshot, next=0;
async function collect(){
 const fs=await statfs(root);
 const data={measuredAt:Date.now(),free:fs.bavail*fs.bsize,total:fs.blocks*fs.bsize};
 for(const [name,path] of Object.entries(locations)){
   try{
    const {stdout}=await run('du',['-s','-B1','--',root+'/'+path],{timeout:3500});
    data[name]=Number(stdout.split(/\s/)[0]);
   }catch{data[name]=null;}
 }
 try{
   const result=await run('python3',['-I','/app/docker/cache-summary.py'],{timeout:1800});
   const {entries,expired}=JSON.parse(result.stdout);
   if(Number.isSafeInteger(entries)&&Number.isSafeInteger(expired))Object.assign(data,{entries,expired});
 }catch{/* Optional index totals may be unavailable while SQLite is busy. */}
 return data;
}
export async function storage(req,res,secret){
 res.setHeader('cache-control','private, no-store');
 if(!secret||req.headers['x-scanner-secret']!==secret||req.method!=='GET'){
   res.writeHead(403);res.end();return;
 }
 if(!snapshot||next<Date.now()){
   pending??=collect().then(value=>{snapshot=value;next=Date.now()+60000;}).finally(()=>{pending=null});
   try{await pending;}catch{res.writeHead(503);res.end();return;}
 }
 res.writeHead(200,{'content-type':'application/json'});
 res.end(JSON.stringify(snapshot));
}
