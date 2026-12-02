// Local-only, fixed-repository updater for an opt-in native-Ubuntu installation.
// Never run this server from Cloudflare Workers or a Docker image.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execFileAsync=promisify(execFile);
export const OFFICIAL_REMOTE='https://github.com/KNDPZ/WASP.git';
export const ONLY_BRANCH='refs/heads/main';
const shaOK=s=>/^[a-f0-9]{40}$/.test(String(s||'').trim());
export function remoteAllowed(s){return ['https://github.com/KNDPZ/WASP','https://github.com/KNDPZ/WASP.git'].includes(String(s||'').trim());}
export function safeSecret(given,expected){
 if(typeof given!=='string'||typeof expected!=='string'||expected.length<32)return false;
 const a=Buffer.from(given),b=Buffer.from(expected);
 return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
export async function defaultRunner(cmd,args,opts={}){
 // Only command lists authored in this module are ever used; no shell interpolation.
 const [executable,argv]=process.getuid?.()===0 && cmd!=='systemctl' && cmd!=='runuser'
   ?['runuser',['-u','wasp','--',cmd,...args]]:[cmd,args];
 const result=await execFileAsync(executable,argv,{cwd:opts.cwd,timeout:opts.timeout||120000,maxBuffer:256*1024,env:process.env});
 return String(result.stdout||'').trim();
}
export function createUpdater({root='/opt/wasp',runner=defaultRunner,fetchImpl=fetch,now=()=>Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),healthUrl='http://127.0.0.1:8788/',service='wasp-native'}={}){
 const repo=path.join(root,'repo'),releases=path.join(root,'releases'),current=path.join(root,'current');
 const state={phase:'idle',running:false,message:'Ready',sha:null,previous_sha:null,updated_at:null};
 const mark=(phase,message,extra={})=>Object.assign(state,{phase,message,updated_at:now(),...extra});
 async function health(){
  for(let i=0;i<24;i++){
   try{const r=await fetchImpl(healthUrl,{redirect:'manual',signal:AbortSignal.timeout(3500)});if(r.ok)return true;}catch{}
   await sleep(2500);
  }
  return false;
 }
 async function run(){
  if(state.running)return false;
  mark('checking','Checking pinned GitHub main branch',{running:true});
  let previous=null,swapped=false,installedSha=null;
  try{
   const remote=await runner('git',['-C',repo,'remote','get-url','origin']);
   if(!remoteAllowed(remote))throw Error('Installed Git remote is not KNDPZ/WASP. Refusing update.');
   previous=await fs.realpath(current);
   if(!previous.startsWith(releases+path.sep))throw Error('Current installation is not a managed release symlink.');
   installedSha=(await runner('git',['-C',current,'rev-parse','HEAD'])).trim();
   if(!shaOK(installedSha))throw Error('Cannot verify installed commit.');
   mark('fetching','Fetching KNDPZ/WASP main');
   await runner('git',['-C',repo,'fetch','--no-tags','--depth=1','origin',ONLY_BRANCH],{timeout:120000});
   const nextSha=(await runner('git',['-C',repo,'rev-parse','FETCH_HEAD'])).trim();
   if(!shaOK(nextSha))throw Error('GitHub did not return a valid commit SHA.');
   if(nextSha===installedSha){mark('current','Already on GitHub main',{sha:installedSha,previous_sha:installedSha});return true;}
   const target=path.join(releases,nextSha);
   if(await fs.stat(target).then(()=>true,()=>false))throw Error('Target release directory already exists; inspect or remove the incomplete staging directory manually.');
   mark('staging','Preparing isolated release '+nextSha.slice(0,8));
   await runner('git',['-C',repo,'worktree','add','--detach',target,nextSha],{timeout:120000});
   // Never run a release with an incomplete dependency install.
   await runner('npm',['install','--include=dev','--no-audit','--no-fund'],{cwd:target,timeout:420000});
   await runner('node',['scripts/build-docs.mjs'],{cwd:target,timeout:90000});
   await runner('node',['--check','src/index.js'],{cwd:target,timeout:15000});
   await fs.writeFile(path.join(target,'.wasp-native-ready'),nextSha+'\n');
   mark('switching','Activating tested source '+nextSha.slice(0,8));
   const tmp=path.join(root,'.current-next-'+process.pid);
   await fs.symlink(target,tmp);await fs.rename(tmp,current);swapped=true;
   await runner('systemctl',['restart',service],{timeout:60000});
   mark('verifying','Checking WASP HTTP health');
   if(!await health())throw Error('New WASP failed health check.');
   mark('success','Updated successfully to '+nextSha.slice(0,8),{sha:nextSha,previous_sha:installedSha});
   return true;
  }catch(e){
   const failure=String(e?.message||e).slice(0,350);
   if(swapped&&previous){
    try{
     mark('rollback','Health/update failure; restoring previous WASP release');
     const tmp=path.join(root,'.current-rollback-'+process.pid);
     await fs.symlink(previous,tmp);await fs.rename(tmp,current);
     await runner('systemctl',['restart',service],{timeout:60000});
     mark('error','Update failed and rollback was applied: '+failure,{sha:installedSha});
    }catch(rollbackErr){mark('error','UPDATE AND ROLLBACK FAILED: '+failure+'; '+String(rollbackErr.message).slice(0,160));}
   }else mark('error','Update failed; running WASP was not replaced: '+failure,{sha:installedSha});
   return false;
  }finally{state.running=false;state.updated_at=now();}
 }
 return {state,run,start(){if(state.running)return false;void run();return true;}};
}
export function createAgentServer({secret,updater=createUpdater()}={}){
 return http.createServer((req,res)=>{
  res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');
  const respond=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return respond(403,{error:'Localhost only'});
  if(!safeSecret(req.headers['x-wasp-native-secret'],secret))return respond(403,{error:'Forbidden'});
  if(req.url==='/status'&&req.method==='GET')return respond(200,{supported:true,...updater.state});
  if(req.url==='/apply'&&req.method==='POST'){
   if(!updater.start())return respond(409,{error:'Update already in progress'});
   return respond(202,{ok:true,message:'Native Ubuntu update started'});
  }
  return respond(404,{error:'Not found'});
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===new URL(import.meta.url).pathname){
 const secret=process.env.WASP_NATIVE_UPDATE_SECRET||'';
 if(secret.length<32)throw Error('WASP_NATIVE_UPDATE_SECRET must be configured.');
 const agent=createAgentServer({secret});agent.listen(8799,'127.0.0.1',()=>console.info('Native WASP update agent listening on localhost only'));
}
