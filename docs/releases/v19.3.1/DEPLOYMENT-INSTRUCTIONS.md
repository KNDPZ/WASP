# WASP v19.3.1 on Portainer / ZimaOS

## Upgrade

1. Keep a verified current state backup, the previous v19.3.0 image and a copy of your stack and flags. Schedule downtime for container replacement. Keep the existing state volume wasp_wasp-v16-local-state mounted at /app/.wrangler/state, four music roots, uploads, certificates and recycle paths. Keep your secrets outside Git.
2. Use the full ZIP in a clean repository or overlay the update ZIP on the exact v19.3.0 full release. Preserve hidden files and review local changes. Commit to the branch used for your stack. Both archives start at the GitHub root. Do not rerun the HIVE SQL migration.
3. In Portainer → Stacks → wasp keep all previous settings including HIVE_SEARCH=1, BROWSER_DELTA_CACHE=1, FORCE_LEGACY=0 and Fast Home. Add WASP_V19_NETWORK_POLISH=0. Check that the WASP service environment includes the mapping already in the ZIP.

       WASP_V19_NETWORK_POLISH: ${WASP_V19_NETWORK_POLISH:-0}

4. Pull the updated branch, rebuild the WASP image from that source or select a newly built tag, then redeploy. Restarting an old image will not install the update. Verify the following on ZimaOS.

```bash
python3 - <<'PY'
import json
from urllib.request import urlopen
expected=False
with urlopen('http://127.0.0.1:8080/api/v19/status',timeout=15) as r:
    s=json.load(r)
flags={k:v['enabled'] for k,v in s['features'].items()}
print(s['release'],flags)
assert s['release']=='19.3.1' and not s['forceLegacy']
assert flags['networkPolish']==expected
assert all(flags[k] for k in ('hiveSearch','browserDeltaCache','fastHome','progressiveBrowse','progressiveGroups','progressiveDetails'))
PY
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
sudo docker stats wasp-v16-staging --no-stream
```

5. Reload the player. Open Users playlists and wait for all nine album covers. Hover over Bruno Mars’s Best or another mosaic. Play must remain above the bottom-right image. Click and verify the first playable track, then click outside the button to open details. Repeat with a custom picture, a broken cover and Tab/Enter.
6. After baseline acceptance set WASP_V19_NETWORK_POLISH=1, redeploy, change expected to True and rerun. This flag affects the instance. Use a separate stack for isolated trials. With the flag on, compare /?wasp_network=0#home to /#home in fresh tabs. The playlist fix is active on both.

## Measure the bridge

From the extracted repository root on ZimaOS run the read-only probe. Use the actual origin mapped to this instance. It sends no credentials. Keep output private if it includes internal routing information.

```bash
python3 scripts/v19-bridge-check.py http://127.0.0.1:8080 https://nullsec.site --samples 5
```

This compares loopback with the public route. For a LAN comparison run from a second machine with the server LAN origin replacing loopback. Each sample uses six sequential GETs per route. Compare equivalent endpoints, encodings and client locations. The first request can include DNS and TLS. Results include server and network time and cannot isolate one proxy hop.

Run scripts/v19-browser-sample.js in DevTools Console just after Home becomes usable. Record actual interaction time separately. The frame marker is available on optimized Fast Home. Results include only retained resource entries. Compare at least 20 cold and 20 returning visits per configuration and route under the same conditions. Use an isolated v18.10.5c reference if available. Targets are first usable Home P95 ≤5 s, returning ≤3 s, search ≤1 s. Compare announcement request spacing, settings transfers, artwork concurrency and playback under throttling.

## Roll back

Set WASP_V19_NETWORK_POLISH=0, redeploy and reload. Check the flag and existing services again. The CSS fix remains. For complete rollback redeploy the retained v19.3.0 image and stack with the same mounts. No database restore or storage deletion is needed for this change. Do not change Nginx, Caddy, Tailscale or scanner defaults based on a single sample.
