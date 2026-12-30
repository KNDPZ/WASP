# WASP v19.3.1g staging and acceptance

1. Keep a consistent backup of state and configuration on separate storage. Confirm restoration on an isolated copy. Record the prior v19.3.1f commit, image ID, variables, ports and mounts. Check current CPU after startup with the same traffic before comparing.
2. Extract the update ZIP over the exact v19.3.1f repository root. Compare custom files with UPDATE-MANIFEST.json first. Preserve .env.example and existing workflows. Keep private settings out of Git. Review GitHub validation. Use the full archive only as an alternative complete tree.
3. In Portainer preserve existing mounts, ports and settings. Keep WASP_V19_PEER_RECOVERY=1, WASP_V19_PEER_BACKOFF=1, WASP_V19_FORCE_LEGACY=0 and WASP_DOCKER_RESPONSE_CACHE=0. Add WASP_V19_HARDENING=0 and rebuild/redeploy. Run on ZimaOS after startup.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py off --suite &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-health-sample.py
```

4. If checks pass and CPU settles, change only WASP_V19_HARDENING to 1, redeploy, wait the same warm-up and run the following.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-health-sample.py &&
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
```

Each sampler run takes three 10-second CPU intervals then checks allocated file sizes. Null means unavailable. Use docker stats --no-stream and df -h /DATA if needed. Cgroup memory.current includes file cache and can differ from Docker stats. Record matching samples after one hour, one day and seven days. Keep earlier samples by copying output. No automatic cleanup.

## Browser and playback

Use a fresh tab. Open Home, an artist, discography, album and a public playlist. Start, seek and skip a song. Check the queue across login and logout. Open a private playlist as test account A, open the side rail, switch to test account B and check the rail, artist Featuring section, stars and profile. Repeat as guest and in a second tab after navigation. The active queue may continue, but account A's private collection must not be browsable. Check Network for unexpected /api/tracks, /api/playlists and /api/user-playlists. Explicit full view and the administrator rail need separate measurements.

On isolated staging, confirm a hidden test track disappears after a rule change and cannot play. Check removal of the test rule. With a controlled test peer, verify that removing permission blocks new requests, restoring it allows reindexing, and an unrelated healthy peer stays playable. Do not interrupt a live peer.

## M4 measurements

Use the same device, origin, account and routes for paired cold and returning runs. Record sample counts and raw timings. For each desktop/mobile and local/bridge combination, capture first paint, Home bootstrap, transferred bytes, requests, first audible playback and errors. Report median and p95 separately by condition. Small samples are preliminary. Compare CPU and storage against matching conditions. Keep rollout pending until the release checklist is reviewed.

## Rollback

Disable optional background work with WASP_V19_HARDENING=0 and redeploy. A page-only comparison uses ?wasp_hardening=0 before the hash. To undo account and response guards, restore the recorded v19.3.1f image and variables with unchanged volumes. Verify the prior peer, collection and rich checks. No schema downgrade or cache deletion.
