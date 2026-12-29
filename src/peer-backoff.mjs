// Best effort, process-local, no database writes. Scope by peer and origin.
// Tickets keep concurrent timeout bursts from counting as sequential failures.
export function peerBackoff(clock=Date.now){
 const states=new Map();
 return {
  begin(key){
   const state=states.get(key);
   if(state&&state.until>clock())return null;
   return {key,state};
  },
  succeed({key}){states.delete(key);},
  fail({key,state}){
   if(states.get(key)!==state)return;
   const attempts=Math.min(7,(state?.attempts||0)+1);
   if(states.size>=512&&!states.has(key))states.delete(states.keys().next().value);
   states.set(key,{attempts,until:clock()+Math.min(900000,30000*2**(attempts-1))});
  },
  reset(key){states.delete(key);}
 };
}
