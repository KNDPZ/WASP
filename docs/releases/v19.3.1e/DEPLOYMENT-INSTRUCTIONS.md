# WASP v19.3.1e · Portainer staging

1. Save the current Git commit, working v19.3.1d Profile Hotfix 1 image and private stack settings. Verify a current durable backup. Keep the volume wasp_wasp-v16-local-state, music and other mounts, ports, and existing flags. No new SQL or cleanup.
2. Extract the update onto the exact v19.3.1d PROFILE1 source, or use the full tree. Upload the contents to the GitHub repository root. Verify .env.example includes WASP_V19_RICH_DETAILS=0. Check src/v19-rich.mjs and scripts/v19-rich-check.py. Review CI.
3. In Portainer, set WASP_V19_RICH_DETAILS=0. Keep WASP_V19_COLLECTIONS=1, existing Fast Home, progressive browse, groups, details, HIVE, query, search, delta, network, resilience, assets and peer backoff enabled. Keep WASP_DOCKER_RESPONSE_CACHE=0 and X_LOCAL_EXPLORER=false. If Compose is maintained manually, add this service environment line. Packaged Compose includes it.

```yaml
      WASP_V19_RICH_DETAILS: ${WASP_V19_RICH_DETAILS:-0}
```

Pull, rebuild and redeploy. Run on ZimaOS.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-rich-check.py off
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-collections-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
```

Expect 19.3.1e and startup.d99f4bd12352e66c088cdd6a.js. SKIP empty peer is unresolved peer coverage. If checks fail, keep the switch off.

4. Set only WASP_V19_RICH_DETAILS=1, redeploy and run the checks below. The sample requires a visible track with an album among the first 25 tracks.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-rich-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-rich-check.py on --base https://nullsec.site
sudo docker stats wasp-v16-staging --no-stream
```

5. Start in a fresh browser tab. Open Artists, one known enriched artist, its full discography, then a known soundtrack from Recently Added → Albums. Test playback, filters and artwork. Do not choose Open complete library during the measured run. Check the console.

```js
const p = performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname);
console.table(['/api/v19/rich-detail','/api/tracks','/api/playlists','/api/user-playlists'].map(path=>({path,count:p.filter(x=>x===path).length})));
console.table(window.__waspStartupTrace?.());
```

Expect detail reads and rich-artist / rich-album trace entries with no full downloads. Check a separate tab with /?wasp_rich=0#artists for preview rollback. Test full view separately for parity. Verify visibility rules using approved test accounts and data. If queues, privacy, identity or resource use regress, turn off WASP_V19_RICH_DETAILS and redeploy. Confirm the off check and previous playback. Use the saved PROFILE1 image and original stack for full rollback, retaining the volume.
