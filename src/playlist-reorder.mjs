// WASP v18.9.7e: validate owned playlist/track permutations without discarding data.
export function validateExactOrder(existing, proposed, limit = 1500) {
  if (!Array.isArray(existing) || !Array.isArray(proposed) || existing.length > limit ||
      proposed.length !== existing.length) return false;
  const owned = new Set(existing);
  if (owned.size !== existing.length) return false;
  const requested = new Set(proposed);
  return requested.size === proposed.length && proposed.every(id => typeof id === 'string' && owned.has(id));
}

export function playlistRanks(playlists, savedOrder) {
  const known = new Map((Array.isArray(savedOrder) ? savedOrder : []).map((id, idx) => [id, idx]));
  const hasOrder = known.size > 0;
  return playlists.map(p => ({...p, rail_order: hasOrder ? (known.has(p.id) ? known.get(p.id) : -1) : null }));
}
