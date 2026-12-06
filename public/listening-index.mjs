// Source-aware constant-time lookups for Recently Listened and Currently Streaming.
// Build once per catalogue revision instead of scanning the whole HIVE for every
// visible history entry or live-stream tile.
export function createListeningTrackIndex(tracks, localOrigin, canonicalOrigin = x => x) {
  const index = new Map();
  const add = (origin, id, track) => {
    if (!origin || !id) return;
    let source = index.get(origin);
    if (!source) { source = new Map(); index.set(origin, source); }
    // Preserve the first catalogue match, as the original Array.find did.
    if (!source.has(String(id))) source.set(String(id), track);
  };
  for (const track of tracks) {
    if (!track?.id) continue;
    const origin = track.origin || localOrigin;
    const id = track.remote_id || track.id;
    add(origin, id, track);
    const canonical = canonicalOrigin(origin);
    if (canonical && canonical !== origin) add(canonical, id, track);
    // Local records are also addressable directly by their un-namespaced ID.
    if (!track.origin) add(localOrigin, track.id, track);
  }
  return index;
}
export function findListeningTrack(index, origin, id) {
  return id == null ? null : index.get(origin)?.get(String(id)) || null;
}
