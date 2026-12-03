// Self-contained synthetic comparison. Run: node scripts/benchmark-search-v18.5.mjs
// This measures CPU-side search preparation, not browser DOM, image or network cost.
import {performance} from 'node:perf_hooks';
import {createCatalogueSearchIndex,selectMixedItems} from '../public/search-index.mjs';

const artistsOf=t=>t.artists;
const artistLine=t=>t.artists.join(', ');
const albumName=t=>t.album;
const artistKey=s=>s.toLowerCase();
const songs=Array.from({length:20000},(_,i)=>({
 id:'song-'+i,title:`Track ${i} Nightfall Remix`,artists:[`Performer ${i%2100}`],
 album:`Release ${Math.floor(i/14)}`,created_at:1700000000+(i%15000),plays:(i*7)%10000
}));
const input=['p','pe','per','perf','perfo','perform','performer','performer 1','night','nightf','nightfall','release 8'];
const oldRecent=q=>songs.filter(t=>!q||`${t.title} ${artistLine(t)} ${albumName(t)}`.toLowerCase().includes(q)).sort((a,b)=>b.created_at-a.created_at).slice(0,100);
const fixedIndex=createCatalogueSearchIndex(songs,{artistsOf,artistLine,albumName,artistKey});
const newRecent=q=>fixedIndex.recentMatches(q,100);
const items=songs.map((t,i)=>({id:t.id,created:t.created_at,plays:t.plays}));
const identity=xs=>xs;
const oldMix=()=>{
 const used=new Set(),take=(ordered,n)=>{const out=[];for(const x of ordered){if(used.has(x.id))continue;used.add(x.id);out.push(x);if(out.length===n)break;}return out;};
 const fresh=take([...items].sort((a,b)=>b.created-a.created),5);
 const hot=take([...items].sort((a,b)=>b.plays-a.plays),5);
 const rest=items.filter(x=>!used.has(x.id));
 return [...fresh,...hot,...take(rest,10)];
};
const newMix=()=>selectMixedItems(items,t=>t.created,t=>t.plays,identity);

function timing(fn,rounds=6){
 for(let i=0;i<2;i++)fn(); // JIT warmup, not part of reported time
 const times=[];
 for(let i=0;i<rounds;i++){
  const start=performance.now();fn();times.push(performance.now()-start);
 }
 return times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
}
for(const q of input){
 const a=oldRecent(q).map(t=>t.id),b=newRecent(q).map(t=>t.id);
 if(a.join('|')!==b.join('|'))throw Error(`Search mismatch for ${q}`);
}
const oldIds=oldMix().map(t=>t.id),newIds=newMix().map(t=>t.id);
if(oldIds.join('|')!==newIds.join('|'))throw Error('Home selection changed');
const before=timing(()=>input.forEach(oldRecent));
const after=timing(()=>input.forEach(newRecent));
const beforeMix=timing(oldMix),afterMix=timing(newMix);
console.log(`Synthetic tracks: ${songs.length}, query fragments: ${input.length}`);
console.log(`Recent-song search: old ${before.toFixed(2)}ms, v18.5 ${after.toFixed(2)}ms (x${(before/Math.max(after,0.001)).toFixed(1)})`);
console.log(`Home top-5 selection: old ${beforeMix.toFixed(2)}ms, v18.5 ${afterMix.toFixed(2)}ms (x${(beforeMix/Math.max(afterMix,0.001)).toFixed(1)})`);
console.log('Numbers are local synthetic CPU measurements, not guaranteed real-device gains.');
