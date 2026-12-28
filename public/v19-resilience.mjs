// Fixed labels only. Never record URLs, queries, account IDs or server text.
export function classify(error){
 if(error?.name==='AbortError'||error?.name==='TimeoutError')return 'timeout';
 if(Number.isInteger(error?.status))return 'http-'+error.status;
 if(error?.name==='TypeError')return 'network';
 return 'invalid-response';
}
export function bootTrace(){
 const events=[];
 return {
  add(step,outcome){
   events.push({step,outcome,ms:Math.round(performance.now())});
   if(events.length>24)events.shift();
  },
  read:()=>events.map(row=>({...row}))
 };
}
export async function startupRead(step,read,enabled,trace,pause=()=>new Promise(r=>setTimeout(r,200))){
 for(let attempt=0;attempt<2;attempt++){
  try{return await read(attempt);}
  catch(e){
   const cause=classify(e);
   const retry=enabled&&!attempt&&['timeout','network','http-408','http-502','http-503','http-504'].includes(cause);
   trace.add(step,(retry?'retry-':'failed-')+cause);
   if(!retry)throw e;
   await pause();
  }
 }
}
// Only the scheduled peer pass receives this handle. Never share private data,
// peer lists or policy results. A revision check failure forces a normal read.
export function reuseLocal(seed,revision,policy,epoch,force,now=Date.now()){
 return !!(seed&&!force&&revision&&revision!=='0'&&seed.revision===revision&&
  policy&&seed.policy===policy&&epoch===seed.epoch&&now>=seed.at&&now-seed.at<30000);
}
