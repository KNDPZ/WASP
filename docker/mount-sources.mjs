// WASP v18.9.4. Docker does not expose the host-side bind source by default.
// Explicit mappings are supplied by the owner in Portainer, and returned only
// through the already authenticated admin music-folders route.
import path from 'node:path';
export function parseMountSourceMap(raw) {
  if (typeof raw !== 'string' || raw.length > 8192) return {};
  let parsed;
  try { parsed=JSON.parse(raw); } catch { return {}; }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') return {};
  const result=Object.create(null);
  for (const [destination,source] of Object.entries(parsed)) {
    if (Object.keys(result).length >= 64) break;
    if (typeof destination !== 'string' || typeof source !== 'string') continue;
    if (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_. -]+)*$/.test(destination)) continue;
    if (!path.posix.isAbsolute(source) || source.length>512 || /[\x00-\x1f\x7f]/.test(source)) continue;
    result[destination]=source;
  }
  return result;
}
export function mountSourcesForRoots(roots, raw) {
  const map=parseMountSourceMap(raw),out=Object.create(null);
  for(const root of roots||[]) {
    if(typeof root === 'string' && Object.hasOwn(map,root)) out[root]=map[root];
  }
  return out;
}
