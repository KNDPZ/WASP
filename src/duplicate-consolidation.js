// WASP v18.7.0a — transactional, non-destructive reference consolidation.
// File fingerprints and physical audio files are never changed in this module.
const rows=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results||[];
const one=async(db,sql,...params)=>await db.prepare(sql).bind(...params).first();
const shaPattern=/^[0-9a-f]{64}$/;

export async function ensureConsolidationSchema(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS duplicate_consolidation_log (
    id TEXT PRIMARY KEY,sha256 TEXT NOT NULL,master_id TEXT NOT NULL,
    source_ids TEXT NOT NULL,summary TEXT NOT NULL,created_at INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS star_votes(
    target_type TEXT NOT NULL,target_key TEXT NOT NULL,voter TEXT NOT NULL,
    stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),updated_at INTEGER NOT NULL,
    PRIMARY KEY(target_type,target_key,voter))`).run();
}

export async function consolidationPreview(db,sha){
  if(typeof sha!=='string'||!shaPattern.test(sha))throw Error('Invalid SHA-256 group.');
  const master=await one(db,'SELECT track_id FROM duplicate_masters WHERE sha256=?',sha);
  const files=await rows(db,`SELECT t.id, t.title, t.artist, t.plays, t.hash AS upload_hash,
    f.sha256 AS folder_hash, f.source_path FROM tracks t
    LEFT JOIN file_fingerprints f ON f.track_id=t.id
    WHERE t.hash=? OR f.sha256=?`,sha,sha);
  // Ignore a source if its upload hash or indexed folder hash no longer matches.
  const indexed=files.filter(x=>x.upload_hash===sha||x.folder_hash===sha);
  if(indexed.length<2)throw Error('There are fewer than two indexed identical recordings. Rescan first.');
  if(!master||!indexed.some(x=>x.id===master.track_id))throw Error('Choose a Master for this exact duplicate group first.');
  if(indexed.length>64)throw Error('This group has too many copies to consolidate at once. Contact the administrator.');
  const source=indexed.filter(x=>x.id!==master.track_id);
  const count=async(table,col,extra='',params=[])=>{
    let sum=0;for(const r of source){const v=await one(db,`SELECT COUNT(*) AS n FROM ${table} WHERE ${col}=? ${extra}`,r.id,...params);sum+=Number(v?.n||0);}return sum;
  };
  const sums={
    playlist_references:await count('playlist_tracks','track_id'),
    user_playlist_references:await count('user_playlist_tracks','track_id'),
    reactions:await count('reactions','track_id'),
    user_reactions:await count('user_song_reactions','track_id'),
    star_votes:await count('star_votes','target_key',"AND target_type='track'"),
    recent_events:await count('recent_listens','track_id',"AND origin=''"),
    plays_to_transfer:source.reduce((n,r)=>n+Math.max(0,Number(r.plays||0)),0)
  };
  // Historical event rows keep their original event IDs, dates and metadata.
  const origin=(await one(db,"SELECT value FROM settings WHERE key='telemetry_instance_id'"))?.value||'';
  sums.telemetry_events=origin?await count('telemetry_events','track_id','AND origin_id=?',[origin]):0;
  const active=await one(db,`SELECT COUNT(*) AS n FROM active_streams
    WHERE origin='' AND expires_at>? AND track_id IN (${indexed.map(()=>'?').join(',')})`,Date.now(),...indexed.map(t=>t.id));
  const total=Object.values(sums).reduce((a,b)=>a+b,0);
  return {sha,master_id:master.track_id,source_ids:source.map(x=>x.id),copies:indexed.length,summary:sums,has_work:total>0,
    active_sessions:Number(active?.n||0),master_title:indexed.find(x=>x.id===master.track_id)?.title||'Unknown recording'};
}

export function consolidationStatements(db,preview,{auditId,now,localOrigin}){
  const {master_id:master,source_ids:sources,sha,summary}=preview;
  const statements=[];
  for(const old of sources){
    // Preserve earliest playlist position if a playlist already contains the master.
    for(const table of ['playlist_tracks','user_playlist_tracks']){
      statements.push(db.prepare(`INSERT INTO ${table}(playlist_id,track_id,added_at)
        SELECT playlist_id,?,added_at FROM ${table} WHERE track_id=?
        ON CONFLICT(playlist_id,track_id) DO UPDATE SET added_at=MIN(${table}.added_at,excluded.added_at)`).bind(master,old));
      statements.push(db.prepare(`DELETE FROM ${table} WHERE track_id=?`).bind(old));
    }
    for(const [table,person] of [['reactions','voter'],['user_song_reactions','user_id']]){
      // A user's existing reaction on the master wins. A like and dislike
      // from two copies cannot turn into conflicting votes on one recording.
      statements.push(db.prepare(`INSERT OR IGNORE INTO ${table}(track_id,${person},kind)
        SELECT ?,s.${person},s.kind FROM ${table} s WHERE s.track_id=?
        AND (s.kind='heart' OR NOT EXISTS(
          SELECT 1 FROM ${table} existing WHERE existing.track_id=? AND existing.${person}=s.${person}
          AND existing.kind IN ('like','dislike')))` ).bind(master,old,master));
      statements.push(db.prepare(`DELETE FROM ${table} WHERE track_id=?`).bind(old));
    }
    statements.push(db.prepare(`INSERT OR IGNORE INTO star_votes(target_type,target_key,voter,stars,updated_at)
      SELECT target_type,?,voter,stars,updated_at FROM star_votes WHERE target_type='track' AND target_key=?`).bind(master,old));
    statements.push(db.prepare("DELETE FROM star_votes WHERE target_type='track' AND target_key=?").bind(old));
    statements.push(db.prepare("UPDATE recent_listens SET track_id=? WHERE track_id=? AND origin=''").bind(master,old));
    if(localOrigin)statements.push(db.prepare('UPDATE telemetry_events SET track_id=? WHERE track_id=? AND origin_id=?').bind(master,old,localOrigin));
    // These are aggregate counters: move rather than recalculate events. Never
    // add the recent-event count to plays: it is a subset of this counter.
    statements.push(db.prepare('UPDATE tracks SET plays=plays+(SELECT plays FROM tracks WHERE id=?) WHERE id=?').bind(old,master));
    statements.push(db.prepare('UPDATE tracks SET plays=0 WHERE id=?').bind(old));
  }
  statements.push(db.prepare(`INSERT INTO duplicate_consolidation_log
    (id,sha256,master_id,source_ids,summary,created_at) VALUES(?,?,?,?,?,?)`)
    .bind(auditId,sha,master,JSON.stringify(sources),JSON.stringify(summary),now));
  return statements;
}
