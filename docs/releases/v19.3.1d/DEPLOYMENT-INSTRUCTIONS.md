# WASP v19.3.1d · ZimaOS staging runbook

## 1. Preserve the working v19.3.1c instance

Keep the known-good v19.3.1c image and commit, private environment, stack configuration and a current verified backup of durable data. The v19.2.1 backup predates current changes. Keep all music, upload, certificate, recycle and /app/.wrangler/state mounts, including wasp_wasp-v16-local-state. This update needs no SQL, pruning or repeated cache cleanup.

## 2. GitHub and Portainer

Extract the update over the exact v19.3.1c full source, or use the complete v19.3.1d tree. Upload the contents at the repository root. Avoid a nested folder. Preserve private settings outside Git. Check that .env.example contains WASP_V19_COLLECTIONS=0 and that both public/v19-collections.mjs and src/v19-collections.mjs were included. GitHub web uploads sometimes omit dotfiles. Review the workflow on the new commit.

If your Portainer stack uses a manually maintained Compose definition, add this line under the same service environment as WASP_V19_NETWORK_POLISH. The packaged Compose already includes it.

```yaml
      WASP_V19_COLLECTIONS: ${WASP_V19_COLLECTIONS:-0}
```

Keep WASP_V19_FORCE_LEGACY=0, WASP_DOCKER_RESPONSE_CACHE=0, X_LOCAL_EXPLORER=false and WASP_V19_PEER_BACKOFF=1. Keep existing Fast Home, browse, groups, details, search, query, network, resilience, assets, HIVE and delta settings. Leave WASP_V19_GROUP_APIS unchanged. Pull the new source, rebuild the image and redeploy with WASP_V19_COLLECTIONS=0.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-collections-check.py off
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
```

The delivery check uses on because frontend bundling stays enabled. Stop activation if these checks fail. Check the build revision and both Compose and Portainer variables.

## 3. Activate on staging

Set only WASP_V19_COLLECTIONS=1 in Portainer and redeploy. Use the following read-only checks. The collection script expects the existing ZimaOS feature set and a populated local library. Empty user or peer lists print SKIP and require separate verification.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-collections-check.py on
sudo docker stats wasp-v16-staging --no-stream
sudo docker exec wasp-v16-staging sh -c 'du -sh /app/.wrangler/state/v3/cache /app/.wrangler/state/v3/observability'
df -h /DATA
```

## 4. Browser acceptance

Use a fresh tab for the normal path. Keep DevTools Network open. Ignore intentional full-view requests when testing bounded routes.

1. Visit /#playlists, /#playlists/users and /#playlists/peer. Check names, counts, primary placement and both mosaic and custom cover play buttons after artwork loads. Check owner links. A selected list shows a loading status and then up to 50 songs.
2. Open a known 50+ song playlist and play before loading page two. Check the queue length, first and last ID and order against the full view. Test Shuffle, a selected song, next across 50, Load more and scroll position. Navigate away during a pending action and confirm it cannot replace another queue.
3. Reload in the same tab with 13+ tracks and check the current song and playback position. Verify no automatic playback. Check audio continuity when browsing another playlist.
4. In a separate test account check private details, public visibility, copy to a test playlist and editor access. Verify guest and different-account denial after logout. Use test data only. Confirm a known missing source warns before partial playback. Decline and check the queue is unchanged.
5. Check Network for /api/v19/collection. Ordinary supported routes should avoid full /api/tracks and /api/playlists. Existing owner management metadata at /api/user/playlists is expected. Use this console summary without sharing IDs or cookies.

```js
console.table(window.__waspStartupTrace?.() || []);
console.table(performance.getEntriesByType('resource')
 .map(r=>({path:new URL(r.name).pathname,ms:Math.round(r.duration),bytes:r.transferSize}))
 .filter(r=>['/api/tracks','/api/playlists','/api/v19/collection'].includes(r.path)));
```

## 5. Rollback

Compare /?wasp_collections=0#playlists/users in a separate tab. For stack rollback set WASP_V19_COLLECTIONS=0, redeploy and run the off check. Confirm Home, existing playlists and audio. If needed restore the saved v19.3.1c image and original stack, retaining the same volume. Do not restore a stale database for a UI rollback. Stop the rollout on private exposure, hidden songs, wrong queues, audio interruption or unexpected catalogue growth. Record browser, route, timings and redacted trace.
