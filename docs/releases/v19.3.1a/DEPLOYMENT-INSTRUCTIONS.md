# WASP v19.3.1a Portainer deployment

## Upload and baseline

1. Save the current stack, environment and v19.3.1 image ID. Retain a verified backup of the current volume. Confirm you can restore it separately. Plan for a container replacement.
2. Use a clean branch. Overlay the update ZIP on the v19.3.1 release or extract the full package at repository root. Preserve local settings. The patch also includes the diagnostic regression script from the prior CI correction. The manifest compares against the original published v19.3.1 ZIP.
3. On GitHub open .env.example after uploading. Hidden files may be missed. Ensure both lines below exist once. This is a template. Never upload your actual .env or credentials.

```env
WASP_V19_NETWORK_POLISH=0
WASP_V19_FAST_HOME_RESILIENCE=0
```

4. Confirm the new public/v19-resilience.mjs, scripts/v19-offline-test-guard.mjs and tests/v19_3_1a_resilience.test.mjs are present. Wait for the new commit's validation result. Review NEW FAILURE lines if the job fails. Do not expand the baseline.
5. In Portainer → Stacks → wasp retain the existing mount sources, including wasp_wasp-v16-local-state at /app/.wrangler/state, all four music roots, uploads, certificates and recycle paths. Keep the working v19.3.1 options including WASP_V19_NETWORK_POLISH=1, WASP_V19_HIVE_SEARCH=1, WASP_V19_BROWSER_DELTA_CACHE=1 and WASP_V19_FORCE_LEGACY=0. Add WASP_V19_FAST_HOME_RESILIENCE=0. Check the service mapping already included in docker-compose.yml.

       WASP_V19_FAST_HOME_RESILIENCE: ${WASP_V19_FAST_HOME_RESILIENCE:-0}

6. Pull the new revision, rebuild the WASP image from the updated source or select the new image tag, and redeploy. No SQL, rescan or peer rebuild is required. Run on ZimaOS with expected=False first.

```bash
python3 - <<'PY'
from urllib.request import urlopen
import json
def get(path):
    with urlopen('http://127.0.0.1:8080/api/v19/'+path,timeout=30) as r:
        return json.load(r)
expected=False
s=get('status')
flags={k:v['enabled'] for k,v in s['features'].items()}
print(s['release'],flags)
assert s['release']=='19.3.1a' and not s['forceLegacy']
assert flags['fastHomeResilience']==expected
assert all(flags[k] for k in ['networkPolish','browserDeltaCache','hiveSearch','fastHome','progressiveBrowse','progressiveGroups','progressiveDetails','indexedSearch'])
c=get('capabilities')['resources']
assert all(c[k] for k in ['fastHome','browserDeltaCache','hiveSearch'])
h=get('hive-search?q=love&limit=25')
print('Peers',h['indexedPeers'],'results',len(h['items']))
assert len(h['items'])<=25
PY
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
sudo docker stats wasp-v16-staging --no-stream
```

## Enable and compare

Change only WASP_V19_FAST_HOME_RESILIENCE to 1, redeploy and repeat with expected=True. Reload all test tabs. The switch is instance-wide. Use a test stack for injected failures.

Compare https://nullsec.site/?wasp_resilience=0#home with https://nullsec.site/#home on the same device. Keep network polish enabled on both. Use a short or empty queue, identical login state and the same observation period. Do not navigate during timing runs. In DevTools Console run the following after Home settles.

```js
console.table(window.__waspStartupTrace());
console.table(performance.getEntriesByType('resource')
 .filter(e=>['/api/v19/status','/api/v19/capabilities','/api/v19/bootstrap','/api/tracks','/api/playlists'].includes(new URL(e.name).pathname))
 .map(e=>({path:new URL(e.name).pathname,ms:Math.round(e.duration),bytes:e.transferSize})));
```

Expect bootstrap-ready on ordinary successful Fast Home with no full tracks. A transient capability timeout may show retry-timeout then bootstrap-ready. Test navigation separately. A route requiring full details can show navigation. Use /?wasp_fast=0#home once to check the legacy path on a test stack. This deliberately downloads the catalogue. With a matching valid revision and policy expect reuse-local after the peer pass. If checks fail, reload-local is intentional. Verify peer sources and playback. Record actual time to interact separately from the frame marker. Compare cold and returning P95 over at least 20 runs each on LAN and the external route.

## Rollback

Set WASP_V19_FAST_HOME_RESILIENCE=0, redeploy and reload. Confirm expected=False and existing HIVE, cache and playback behavior. The trace and early navigation guards remain. For full rollback deploy the previous v19.3.1 image and saved stack with the same mounts. Do not drop tables, restore the old pre-HIVE backup or delete state.
