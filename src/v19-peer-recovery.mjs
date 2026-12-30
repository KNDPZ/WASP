// Registration does not imply a recent successful health check.
export function peerHealth(row, now=Date.now()){
 if(row.last_error)return 'unavailable';
 if(!(Number(row.last_ok)>0))return 'unverified';
 return Number(row.last_ok)<now-86400000?'stale':'healthy';
}

export const retryablePublication = "l.last_ok IS NOT NULL AND (l.last_error IS NULL OR l.last_error='Catalogue sync failed')";
const permission = `EXISTS(SELECT 1 FROM user_published_peers l
 LEFT JOIN user_peer_permissions p ON p.user_id=l.user_id
 WHERE l.id=user_published_peers.id AND ${retryablePublication}
 AND COALESCE(p.enabled,(SELECT CAST(value AS INTEGER) FROM settings WHERE key='user_publish_default'),0)=1)`;

export function healthWrite(db,peer,ok,count=null,now=Date.now()){
 const community=peer.community===true;
 const table=community?'user_published_peers':'peers';
 const fields=ok?'last_ok=?,last_error=NULL,track_count=COALESCE(?,track_count)':"last_error='Catalogue sync failed'";
 const values=ok?[now,count]:[];
 if(community)values.push(now);
 return db.prepare(`UPDATE ${table} SET ${fields}${community?',last_checked=?':''}
 WHERE id=? AND url=? ${community?'AND '+permission:''}`).bind(...values,peer.id,peer.url);
}

// D1 batches are transactional. A failed registration check must roll back
// the snapshot as well as its health update. Invalid JSON raises a SQL error.
export function registrationGuard(db,peer){
 const community=peer.community===true;
 const table=community?'user_published_peers':'peers';
 return db.prepare(`SELECT json(CASE WHEN EXISTS(SELECT 1 FROM ${table}
 WHERE id=? AND url=? ${community?'AND '+permission:''})
 THEN 'true' ELSE 'registration changed' END)`).bind(peer.id,peer.url);
}
