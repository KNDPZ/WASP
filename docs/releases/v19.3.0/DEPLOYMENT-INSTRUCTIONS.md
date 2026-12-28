# Portainer deployment from WASP v19.2.1

1. Schedule a maintenance window. Record your working commit, image ID, Portainer stack YAML, flags and mount mappings. Back up the current state volume with WASP stopped and verify a restore on a disposable copy. Keep the old image. The December 28 before.sqlite backup predates HIVE activation and any later edits. Do not restore it for this update.
2. Use a clean branch. Either extract the full ZIP at repository root or overlay the update on the exact v19.2.1 full ZIP. Preserve dotfiles. Review UPDATE-MANIFEST.json and your local customizations. Keep secrets outside Git. Commit to your selected deployment branch.
3. In Portainer → Stacks → wasp, preserve all existing volume and music binds, especially wasp_wasp-v16-local-state at /app/.wrangler/state. Preserve HIVE=1 (WASP_V19_HIVE_SEARCH), query APIs, search APIs, progressive flags, Fast Home and FORCE_LEGACY=0. Keep GROUP_APIS at its current value. No SQL, scanner reset or peer rebuild.
4. Add WASP_V19_BROWSER_DELTA_CACHE=0 under environment variables. The WASP service environment mapping must include the following line, already in the new Compose file.

       WASP_V19_BROWSER_DELTA_CACHE: ${WASP_V19_BROWSER_DELTA_CACHE:-0}

5. Pull the new Git revision and rebuild the WASP image from the updated source using your existing build workflow. If the stack uses a prebuilt image, select that new tag. Update/redeploy the stack and wait for readiness. A restart alone does not replace the image or container environment.
6. Run this on ZimaOS first with expected=0. Confirm the existing progressive and HIVE flags are unchanged and test the regular browser paths. For the canary set the variable to 1, save with Redeploy, then run again with expected=1.

```bash
python3 - <<'PY'
import json
from urllib.request import urlopen
expected=0
def get(path):
    with urlopen('http://127.0.0.1:8080/api/v19/'+path,timeout=30) as r:
        return json.load(r)
s=get('status')
c=get('capabilities')['resources']
print(s['release'], {k:v['enabled'] for k,v in s['features'].items()}, c)
assert s['release']=='19.3.0'
assert s['features']['browserDeltaCache']['enabled']==bool(expected)
assert bool(c.get('browserDeltaCache'))==bool(expected)
assert all(c[k] for k in ('fastHome','hiveSearch','progressiveBrowse','progressiveDetails'))
PY
```

7. On HTTPS or localhost, use a fresh browser profile with no saved queue. In Network inspect /api/v19/bootstrap?limit=12. Expect X-WASP-Cache snapshot, then validated on reload with unchanged data. A changing catalogue may yield delta or snapshot. Inspect Application → IndexedDB → wasp-public-pages-v1. Plain HTTP LAN addresses may lack Web Crypto. Use /?wasp_delta=0#home for a control. Do not share cookies or base headers.
8. Follow the checklist before broader use. The switch applies to eligible clients on the instance. Use a staging instance for isolated testing. For rollback set WASP_V19_BROWSER_DELTA_CACHE=0, redeploy and reload open tabs. Verify both indicators are false and ordinary bootstrap, HIVE and playback work. If necessary restore the prior v19.2.1 image and stack against the same mounts. No volume deletion or SQL rollback. To remove residual metadata close other tabs and delete only wasp-public-pages-v1 in browser storage.
