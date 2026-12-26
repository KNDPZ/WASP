// WASP v19.1.1b: public, credential-free, READ-ONLY remote smoke check.
// Does not call music/audio, mutate settings, apply migrations or enable flags.
const input=process.argv[2];
if(!input){console.error('Usage: node scripts/v19_activation_probe.mjs http://your-wasp-host:8080');process.exit(2);}
let base;
try{
  base=new URL(input);
  if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||base.pathname!=='/')throw Error('Invalid server origin');
}catch{console.error('Supply only a trusted http(s) WASP origin, without credentials, paths or query strings.');process.exit(2);}
async function check(path){
  const timeout=AbortSignal.timeout(10000);
  const res=await fetch(new URL(path,base),{method:'GET',signal:timeout,redirect:'error',headers:{accept:'application/json'},cache:'no-store'});
  let body=null;try{body=await res.json();}catch{}
  return {status:res.status,body};
}
try{
 const version=await check('/api/version');
 const status=await check('/api/v19/status');
 const capabilities=await check('/api/v19/capabilities');
 const flags=status.body?.features||{};
 const summary={
  version:{httpStatus:version.status,installed:version.body?.version||null},
  status:{httpStatus:status.status,release:status.body?.release||null,mode:status.body?.mode||null,
    forceLegacy:status.body?.forceLegacy??null,queryApis:flags.queryApis?.enabled??null,
    indexedSearch:flags.indexedSearch?.enabled??null,fastHome:flags.fastHome?.enabled??null},
  capabilities:{httpStatus:capabilities.status,fastHome:capabilities.body?.resources?.fastHome??null,
    search:capabilities.body?.resources?.search??null},
  activationAuthorized:false
 };
 console.log(JSON.stringify(summary,null,2));
 if(version.status!==200||status.status!==200){process.exitCode=1;}
}catch{console.error('Read-only probe failed (network, unexpected redirect, or invalid JSON). No changes made.');process.exitCode=1;}
