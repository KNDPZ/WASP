// Independent of the UI rollback switch. Only the local Docker Cache API
// retains legacy catalogue payloads on this installation's persistent disk.
const catalogues=new Set(['/api/tracks','/api/playlists','/api/user-playlists']);
export const dockerCacheGuard=env=>env.WASP_RUNTIME==='docker'&&String(env.WASP_DOCKER_RESPONSE_CACHE??'0')!=='1';
export const skipResponseCache=(env,path)=>dockerCacheGuard(env)&&catalogues.has(path);
