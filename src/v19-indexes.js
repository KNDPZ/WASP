// v19.0.2: optional catalogue indexes and offline-only shadow comparisons.
// NO automatic DDL and NO background scan. Apply the SQL separately in staging.
// Index expressions must match src/v19-catalogue.js exactly.
export const V19_INDEX_NAMES = Object.freeze([
  'idx_v19_tracks_recent_id',
  'idx_v19_tracks_artist_album_group'
]);
export const V19_INDEX_SQL = Object.freeze([
  'CREATE INDEX IF NOT EXISTS idx_v19_tracks_recent_id ON tracks(created_at DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_v19_tracks_artist_album_group ON tracks(LOWER(TRIM(artist)), LOWER(TRIM(album)))'
]);

export async function inspectV19Indexes(DB) {
  // sqlite_master is small; never query large music tables just to check readiness.
  const sql="SELECT name FROM sqlite_master WHERE type='index' AND name IN (?,?)";
  const rows=(await DB.prepare(sql).bind(...V19_INDEX_NAMES).all()).results||[];
  const installed=new Set(rows.map(x=>x.name));
  return {ready:V19_INDEX_NAMES.every(x=>installed.has(x)),
    present:V19_INDEX_NAMES.filter(x=>installed.has(x)),
    missing:V19_INDEX_NAMES.filter(x=>!installed.has(x))};
}

// Operator/staging test only. Not exported as an HTTP endpoint or scheduled job.
// Compare the new grouped query's semantic keys/counts with an independent
// unpaged reference aggregation over a bounded number of *groups*.
// Both queries may inspect many rows; NEVER run automatically on live D1.
export async function compareV19GroupShadow(DB,{kind='artists',limit=25}={}) {
  if(!['artists','albums'].includes(kind)||!Number.isSafeInteger(limit)||limit<1||limit>100)
    throw new RangeError('Invalid shadow audit scope');
  const ka='LOWER(TRIM(artist))',kb='LOWER(TRIM(album))';
  const select=kind==='albums'?`${ka} AS ka, ${kb} AS kb, COUNT(*) AS n`:`${ka} AS ka, COUNT(*) AS n`;
  const group=kind==='albums'?`${ka},${kb}`:ka;
  // The reference deliberately groups in a nested query and sorts outside;
  // the optimized query matches the paginated API expression and order.
  const reference=`SELECT * FROM (SELECT ${select} FROM tracks GROUP BY ${group}) ORDER BY ka${kind==='albums'?',kb':''} LIMIT ?`;
  const optimized=`SELECT ${select} FROM tracks GROUP BY ${group} ORDER BY ka${kind==='albums'?',kb':''} LIMIT ?`;
  const [a,b]=await Promise.all([
    DB.prepare(reference).bind(limit).all(),DB.prepare(optimized).bind(limit).all()
  ]);
  const rows=value=>(value.results||[]).map(r=>kind==='albums'
    ?[String(r.ka),String(r.kb),Number(r.n)] :[String(r.ka),Number(r.n)]);
  const oldRows=rows(a),newRows=rows(b);
  return {kind,groupsCompared:newRows.length,match:JSON.stringify(oldRows)===JSON.stringify(newRows)};
}
