# WASP v19.3.1c · ZimaOS and Portainer

## 1. Preserve the working deployment

Save the current Portainer stack and private environment securely, record the v19.3.1b image ID and retain a verified backup of durable data. Do not copy the entire 55 GiB state onto a drive with 24 GiB free. Existing cache cleanup is irreversible. It does not restore deleted responses. They can be fetched again. Plan downtime for the stop and restart.

Extract the update over exact v19.3.1b or use the full tree. Upload the contents to the repository root. Check .env.example, scripts/wasp-cache-care.py, docker/cache-summary.py, docker/storage.mjs, src/docker-cache.mjs, src/peer-backoff.mjs, generated frontend manifest and new startup JS. Do not upload your real .env. Review the commit and CI. No PowerShell is required.

## 2. Rebuild

In Portainer → Stacks → wasp pull the correct source, rebuild and redeploy. Preserve /app/.wrangler/state on wasp_wasp-v16-local-state and all music, certificate, upload and recycle mounts. Keep existing ports, Fast Home, HIVE, browser cache, resilience, network polish and frontend assets. Keep force legacy 0 and grouped APIs unchanged. The supplied Compose file has the new mappings. For a manual stack add the following under the existing service environment.

```yaml
      WASP_DOCKER_RESPONSE_CACHE: ${WASP_DOCKER_RESPONSE_CACHE:-0}
      WASP_V19_PEER_BACKOFF: ${WASP_V19_PEER_BACKOFF:-0}
      X_LOCAL_EXPLORER: "${X_LOCAL_EXPLORER:-false}"
```

Start with 0, 0 and false respectively. The first 0 prevents persistent catalogue cache writes. It is independent of the frontend flag. For manual stacks copy the service logging block from docker-compose.yml if you use json-file and want three 20m logs. Preserve existing external logging arrangements. Enable peer backoff separately with WASP_V19_PEER_BACKOFF=1 after a successful first check. No database migration or AWS change.

```bash
sudo docker inspect wasp-v16-staging --format '{{.Image}} {{.State.Status}} {{.RestartCount}} {{.State.OOMKilled}}'
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py http://127.0.0.1:80 on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
python3 - <<'PY'
import json, urllib.request
s=json.load(urllib.request.urlopen('http://127.0.0.1:8080/api/v19/status',timeout=15))
assert s['release']=='19.3.1c' and s['dockerCatalogueCacheBypass'] is True
print('PASS',s['release'],'Docker catalogue protection enabled')
PY
```

## 3. Preview and clean on the ZimaOS host

The tool is for the named ZimaOS deployment with local Docker, host Python 3 and SQLite. It can also run on v19.3.1b from the standalone download if space is urgent. The older release continues writing catalogue cache. Prefer upgrading first. Run on the host, outside the container. Stop other maintenance and avoid simultaneous Portainer redeployments. Copy the utility from the new image into a private directory and verify the expected SHA-256 before running it as root.

```bash
CARE_DIR=$(mktemp -d) &&
sudo docker cp wasp-v16-staging:/app/scripts/wasp-cache-care.py "$CARE_DIR/care.py" &&
printf '%s  %s\n' 59ec87e8c99c5172ce2e1253d0f225569d52c9318694c85bc49080519a5c2b51 "$CARE_DIR/care.py" | sha256sum -c - &&
sudo python3 -I "$CARE_DIR/care.py"
```

Expect the exact volume name, eligible endpoints, counts and GiB. Numbers can change while serving traffic. Stop on any error or unexpected paths. In the same terminal during the quiet window run the following after checking the preview.

```bash
sudo python3 -I "${CARE_DIR:?Run preview first}/care.py" --apply
df -h /DATA
sudo docker inspect wasp-v16-staging --format '{{.State.Status}} restarts={{.RestartCount}} OOM={{.State.OOMKilled}}'
sudo docker exec wasp-v16-staging du -sh /app/.wrangler/state/v3/cache
```

The host helper verifies the container, mount and D1 counts. It stops WASP, checks for competing containers, checks D1 and the cache database, and validates the current expiry again. Only recognized public API rows with a unique, present blob expired for more than five minutes are selected. The transaction commits before files are unlinked. Interrupted cleanup can leave unreferenced files. Ambiguous, missing, shared and unindexed files are skipped. Do not remove the blobs directory. The tool attempts restart even after an exception. After host shutdown or interruption check container state and run sudo docker start wasp-v16-staging if stopped. On any failed integrity check stop maintenance and retain the error. Never reset the volume.

## 4. Monitor and roll back

In Admin → Settings → General → Storage & Diagnostics click Check storage. Compare with df and du. Observe actual usage at 1 h, 24 h and 7 days. The state filesystem may also contain other services. Log rotation limits rotated container logs only. The Local Explorer opt-out may be ineffective for this runtime. Check OTLP counts and trace store size without clearing trace history.

```bash
sudo docker logs --since 3m wasp-v16-staging 2>&1 | grep -c 'error exporting spans'
sudo docker exec wasp-v16-staging du -sh /app/.wrangler/state/v3/observability
sudo docker stats wasp-v16-staging --no-stream
```

If legacy CPU or latency regresses, WASP_DOCKER_RESPONSE_CACHE=1 restores previous behavior after redeployment. Watch storage closely. Disable optional delays with WASP_V19_PEER_BACKOFF=0. Restore X_LOCAL_EXPLORER=true to test previous runtime behavior. Restore the saved image and stack if needed, keeping the same volumes. Do not rewind the live database to restore response cache data.
