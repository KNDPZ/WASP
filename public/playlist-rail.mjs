// WASP v18.9.7d: pure UI helpers shared by playlist rail and tests.
export const playlistIsUnfinished = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  return Boolean(job && job.state === 'draft');
};
export const playlistRailOrder = (playlists, imports = new Map()) =>
  [...playlists].sort((a,b)=>Number(playlistIsUnfinished(a,imports))-Number(playlistIsUnfinished(b,imports)) ||
    ((a.rail_order != null || b.rail_order != null) ?
      (a.rail_order == null ? Infinity : Number(a.rail_order)) - (b.rail_order == null ? Infinity : Number(b.rail_order)) : 0) ||
    (a.rail_order != null && b.rail_order != null ? 0 : (Number(b.created_at)||0)-(Number(a.created_at)||0)) ||
    String(a.name||'').localeCompare(String(b.name||'')));
export const playlistRailStatus = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  if(job?.state==='draft')return {kind:'unfinished',label:'Unfinished',details:`${Number(job.matched)||0}/${Math.max(0,Number(job.total)||0)} found · ${Number(job.missing)||0} missing`};
  return {kind:playlist?.is_public?'public':'private',label:playlist?.is_public?'Public':'Private',details:''};
};
export const playlistDropTrackIds=(raw=[])=>[...new Set(raw.map(x=>x&&typeof x==='object'?(x.ref||x.track_id||x.id):x).filter(Boolean).map(String))];

// Reorder an ID immediately before/after another ID, preserving all references.
export function moveRailItem(ids, sourceId, targetId, after = false) {
  const list = [...ids];
  const from = list.indexOf(sourceId), to = list.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return list;
  list.splice(from, 1);
  const anchor = list.indexOf(targetId);
  list.splice(anchor + (after ? 1 : 0), 0, sourceId);
  return list;
}

// A playlist-card selection can replace its own DOM element during the click.
// e.target.closest() then loses the panel ancestry; the immutable dispatch
// path is the reliable source for outside-click decisions.
export function playlistClickWasWithin(event, ...containers) {
  const path=typeof event?.composedPath==='function'?event.composedPath():[];
  return containers.some(container=>container && (path.includes(container) || container.contains?.(event?.target)));
}

// Deliberate drag-out removal threshold. A drag is removable only when the
// pointer is well outside the *scrollable list*, not merely between cards.
export function playlistDragOutside(rect,x,y,threshold=72){
  if(!rect||!Number.isFinite(x)||!Number.isFinite(y)||x<=0||y<=0)return false;
  return x<rect.left-threshold||x>rect.right+threshold||y<rect.top-threshold||y>rect.bottom+threshold;
}
