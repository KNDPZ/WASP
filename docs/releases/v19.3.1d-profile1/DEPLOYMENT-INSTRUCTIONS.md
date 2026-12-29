# Profile patch 1 · ZimaOS

Preserve the current commit, working image, stack and verified durable backup. Overlay the extracted update on the exact original 19.3.1d GitHub root or use the full tree. Check that public/wasp-static/startup.530a2d95fc3979bf8c40ef1f.js and src/frontend-manifest.js both reached GitHub. Pull, rebuild and redeploy in Portainer. Keep all flags, including WASP_V19_COLLECTIONS=1, frontend assets, peer backoff and cache protection. Keep all mounts and ports. No cleanup or migration.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-collections-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
```

Expect Profile route patch 1 and both PASS lines. Open a fresh tab on the same origin for the entire browser test. Navigate Home → Profile or Find Users → Users playlists → Sample Public Playlist → Play All before Load more. Check the queue, actual playback, and next across item 50. In DevTools check the following before refreshing.

```js
const paths = performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname);
console.table(['/api/v19/collection','/api/tracks','/api/playlists','/api/user-playlists'].map(path=>({path,count:paths.filter(p=>p===path).length})));
console.log('Queued',JSON.parse(sessionStorage.getItem('wasp:playback-session:v1820')||'{}').ids?.length);
console.table(window.__waspStartupTrace?.());
```

Expect profile / bounded-workspace, collection reads, zero full endpoint requests and 70 queued when all songs are playable. Verify refresh and guest restrictions separately. If the bridge and direct host differ, check status on each. Roll back by restoring the exact previous image and stack with the existing volume. A tab bypass disables collections but does not undo this profile patch.
