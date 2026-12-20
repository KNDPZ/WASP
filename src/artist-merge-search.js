// Bounded artist-credit suggestions for the administrator's master-merge editor.
// Combines local catalogue credits and saved peer snapshots; never changes tracks.
export const creditKey = value => String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export function extractCreditNames(row){
  const raw=String(row?.artist||'').trim();
  let credits=[];
  if(Array.isArray(row?.artists))credits=row.artists;
  else if(typeof row?.artists==='string'){
    try{const parsed=JSON.parse(row.artists);if(Array.isArray(parsed))credits=parsed;}catch{}
  }
  // Keep the full artist credit too: collaborations can be approved as one exact alias.
  return [...new Set([raw,...credits].map(x=>String(x||'').trim()).filter(Boolean))];
}
export function mergeArtistSearchResults({local=[],peer=[],shards=[]}={},query='',limit=40){
  const key=creditKey(query);if(key.length<2)return [];
  const found=new Map();
  function push(row,source,count=1){
    if(!row||typeof row!=='object')return;
    for(const name of extractCreditNames(row)){
      const norm=creditKey(name);
      if(!norm.includes(key)||norm.length>200)continue;
      const item=found.get(norm)||{name,local_songs:0,peer_songs:0};
      if(source==='local')item.local_songs+=Math.max(0,Number(count)||0);
      else item.peer_songs+=Math.max(0,Number(count)||0);
      found.set(norm,item);
    }
  }
  for(const row of local)push(row,'local',row.song_count||1);
  for(const row of peer)push(row,'peer',row.song_count||1);
  // Peer shards contain cached songs, not a live full peer scan.
  let checked=0;
  for(const shard of shards){
    let rows=[];try{rows=typeof shard.body==='string'?JSON.parse(shard.body):shard.body;}catch{}
    if(!Array.isArray(rows))continue;
    for(const row of rows){
      if(++checked>15000)break;
      if(creditKey(row?.artist).includes(key)||(Array.isArray(row?.artists)&&row.artists.some(n=>creditKey(n).includes(key))))push(row,'peer',1);
    }
    if(checked>15000)break;
  }
  return [...found.values()].sort((a,b)=>{
    const ak=creditKey(a.name),bk=creditKey(b.name);
    const rank=s=>s===key?0:s.startsWith(key)?1:2;
    return rank(ak)-rank(bk)||(b.local_songs+b.peer_songs)-(a.local_songs+a.peer_songs)||a.name.localeCompare(b.name);
  }).slice(0,Math.max(1,Math.min(60,limit)));
}
