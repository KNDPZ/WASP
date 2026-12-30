# WASP v19.3.1f staging deployment

1. Record the v19.3.1e Git commit, image ID, stack variables, ports, mounts and volume names. Take a consistent backup of persistent state and configuration on separate storage. Confirm it can be restored. Keep /music, uploads and the existing state volume intact.
2. For the supplied v19.3.1e tree, extract the update ZIP and upload its contents at the GitHub repository root. Preserve hidden .env.example and existing workflows. Compare custom files against UPDATE-MANIFEST.json before replacing them. The full archive is an alternative source tree. Keep private settings outside Git. Review CI before deploying.
3. In Portainer preserve all active flags including WASP_V19_PEER_BACKOFF=1, WASP_V19_RICH_DETAILS=1, WASP_V19_NETWORK_POLISH=1, WASP_V19_FORCE_LEGACY=0 and WASP_DOCKER_RESPONSE_CACHE=0. Set WASP_V19_PEER_RECOVERY=0 and rebuild/redeploy the stack. Keep the same service, volume mappings and ports. Run on ZimaOS.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-peer-check.py off
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-rich-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-collections-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
```

4. If these pass, change only WASP_V19_PEER_RECOVERY to 1 and redeploy. Wait for startup and run the following.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-peer-check.py on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-peer-check.py on --base https://nullsec.site
sudo docker stats wasp-v16-staging --no-stream
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
```

5. Compare the registry and indexed counts. An offline registration can remain listed. Zero indexed peers means no live peer coverage. Recheck sustained CPU and memory after five minutes. On a fresh tab open an artist, discography and album, start a track, seek, skip and check queue continuity. Verify no full tracks or playlists in Network. Reopen a tile with missing art within 45 seconds and inspect the same URL. New or concurrent misses can still appear.
6. On an isolated test peer only, check outage, restore, publication revocation and reapproval. After revocation check a fresh search and new relay request. Restricted content must disappear and access must fail. A response already streaming can finish. On restore allow the scheduled catalogue and shard passes to run. Verify unrelated sources still play. Do not disconnect production peers for this exercise.

## Rollback

Set WASP_V19_PEER_RECOVERY=0, redeploy and repeat the off check with a fresh tab. If still affected, restore the recorded v19.3.1e image and prior variables with the same volumes, then verify playback and rich details. No database downgrade is required. The switch does not rewind health records. Keep the backup for actual data recovery only.
