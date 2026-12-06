// v18.7.0b — durable recycle journal. Files are stored by the local gateway;
// D1/SQLite holds only records created by an explicit WASP recycle operation.
export const shaValid=sha=>/^[a-f0-9]{64}$/.test(String(sha||''));
export const folderValid=id=>/^folder-[a-f0-9]{40}$/.test(String(id||''));
export const uuidValid=id=>/^[a-f0-9-]{36}$/.test(String(id||''));
export async function ensureRecycleSchema(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS duplicate_recycle_items (
    id TEXT PRIMARY KEY,track_id TEXT NOT NULL,master_id TEXT NOT NULL,
    sha256 TEXT NOT NULL,size INTEGER NOT NULL,title TEXT NOT NULL,artist TEXT NOT NULL,
    original_path TEXT NOT NULL,storage_name TEXT NOT NULL,
    created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending')`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_duplicate_recycle_state_date ON duplicate_recycle_items(state,created_at DESC)').run();
}
export async function recycleEnabled(db){
  return (await db.prepare("SELECT value FROM settings WHERE key='duplicate_recycle_enabled'").first())?.value==='1';
}
const SORT={title:'title COLLATE NOCASE',artist:'artist COLLATE NOCASE',size:'size',original_path:'original_path COLLATE NOCASE',created_at:'created_at'};
export async function readRecycleItems(db,{sort='created_at',direction='',offset=0,limit=100}={}){
  if(!Object.hasOwn(SORT,sort))sort='created_at';
  const dir=direction==='asc'?'ASC':direction==='desc'?'DESC':sort==='created_at'||sort==='size'?'DESC':'ASC';
  const safeOffset=Math.min(100000,Math.max(0,Math.floor(Number(offset)||0)));
  const safeLimit=Math.min(100,Math.max(1,Math.floor(Number(limit)||100)));
  const records=(await db.prepare(`SELECT * FROM duplicate_recycle_items WHERE state='recycled' ORDER BY ${SORT[sort]} ${dir},id ASC LIMIT ? OFFSET ?`).bind(safeLimit,safeOffset).all()).results||[];
  const count=(await db.prepare("SELECT COUNT(*) AS n FROM duplicate_recycle_items WHERE state='recycled'").first())?.n||0;
  return {items:records,total:Number(count),offset:safeOffset,limit:safeLimit,sort,direction:dir.toLowerCase()};
}
