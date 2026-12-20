// WASP v18.9.7d: pure UI helpers shared by playlist rail and tests.
export const playlistIsUnfinished = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  return Boolean(job && job.state === 'draft');
};
export const playlistRailOrder = (playlists, imports = new Map()) =>
  [...playlists].sort((a,b)=>Number(playlistIsUnfinished(a,imports))-Number(playlistIsUnfinished(b,imports)) ||
    (Number(b.created_at)||0)-(Number(a.created_at)||0) || String(a.name||'').localeCompare(String(b.name||'')));
export const playlistRailStatus = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  if(job?.state==='draft')return {kind:'unfinished',label:'Unfinished',details:`${Number(job.matched)||0}/${Math.max(0,Number(job.total)||0)} found · ${Number(job.missing)||0} missing`};
  return {kind:playlist?.is_public?'public':'private',label:playlist?.is_public?'Public':'Private',details:''};
};
export const playlistDropTrackIds=(raw=[])=>[...new Set(raw.map(x=>x&&typeof x==='object'?(x.ref||x.track_id||x.id):x).filter(Boolean).map(String))];
