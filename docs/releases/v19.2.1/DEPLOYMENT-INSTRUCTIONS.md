# GitHub and Portainer deployment

1. The update-only archive applies to the exact v19.2.0b source root. Upload its extracted paths to KNDPZ/WASP and commit using GitHub or your preferred Git client. The full archive contains the complete repository root, including hidden configuration paths. Preserve unrelated work and do not upload production state. No PowerShell.
2. Confirm Stage 3 browser checks. Preserve the current Portainer stack, exact bind mounts, image SHA, and fresh WAL-consistent DB backup on a data volume. Rehearse restore separately. Do not overwrite current user data with an old snapshot.
3. Build/deploy v19.2.1 with the following environment, preserving all existing unrelated values.

```yaml
WASP_V19_FORCE_LEGACY: "0"
WASP_V19_QUERY_APIS: "1"
WASP_V19_SEARCH_APIS: "1"
WASP_V19_FAST_HOME: "1"
WASP_V19_PROGRESSIVE_BROWSE: "1"
WASP_V19_PROGRESSIVE_GROUPS: "1"
WASP_V19_PROGRESSIVE_DETAILS: "1"
WASP_V19_GROUP_APIS: "0"
WASP_V19_HIVE_SEARCH: "0"
```

Confirm /api/version and /api/v19/status report 19.2.1 and hiveSearch.enabled=false. Verify all previously enabled capabilities, search, music playback, and queues.

## Optional migration (maintenance window only)

The script is included in the Docker image at /app/scripts/v19_2_1_hive_index.sql. It contains additive tables/FTS and invalidation triggers; existing tracks and playlists remain unchanged. It does not rebuild local FTS or scan music.

First validate against an isolated copy of your actual D1 SQLite database. On ZimaOS identify the **actual** running container (previously wasp-v16-staging), its image and persistent state mount using Portainer or these read-only commands.

```bash
sudo docker ps --format '{{.Names}} {{.Image}}'
sudo docker inspect wasp-v16-staging --format '{{json .Mounts}}'
sudo docker exec wasp-v16-staging find /app/.wrangler/state/v3/d1 -name '*.sqlite' -type f
```

Confirm the verified database is the WASP catalogue with tracks, settings, peers, peer_catalogue_chunks and ready local FTS. Back up the actual storage, including WAL, and stop the WASP container so no DB writers remain. If /app/.wrangler/state is not a persistent mount shared by the stopped container, do not assume the following command can see the DB. Use the verified persistent storage mapping instead.

With the stopped container and its verified persistent mount, use the **new image** to execute the additive migration (replace the image value with the exact image ID from docker inspect; never use an unrelated image):

```bash
IMAGE=$(sudo docker inspect wasp-v16-staging --format '{{.Image}}')
sudo docker run --rm --network none --volumes-from wasp-v16-staging \
  --entrypoint /bin/sh "$IMAGE" -c 'cd /app && npx --no-install wrangler d1 execute DB --local --config wrangler.local.jsonc --persist-to /app/.wrangler/state --file scripts/v19_2_1_hive_index.sql'
```

Only proceed on success. If the Wrangler adapter rejects trigger syntax or the database path is ambiguous, stop and inspect the migration error; do not recreate the database or force a restore. Cloudflare remote D1 requires separate staging validation and an explicitly selected database; do not run the Docker command against production Cloudflare.

Restart the container with HIVE_SEARCH still OFF. Verify core API/player. In Portainer set only WASP_V19_HIVE_SEARCH=1, redeploy. The scheduler indexes at most one eligible dirty shard per tick; the existing bounded peer refresh can check one peer per five-minute slot. The admin readiness endpoint shows total and pending shards when enabled. Offline/unapproved peers may have pending shards without blocking other peers.

## Canary on ZimaOS

```bash
WASP_CANARY_QUERY='replace with a known song or artist' python3 - <<'PY'
import json, os
from urllib.request import urlopen
from urllib.parse import urlencode
base='http://127.0.0.1:8080'
def get(path, **params):
    return json.load(urlopen(base+path+('?' + urlencode(params) if params else ''), timeout=30))
s=get('/api/v19/status')
c=get('/api/v19/capabilities')
assert s['release']=='19.2.1'
assert s['features']['hiveSearch']['enabled']
assert c['resources']['hiveSearch']
q=os.environ['WASP_CANARY_QUERY'].strip()
r=get('/api/v19/hive-search', q=q, limit=25)
assert len(r['items'])<=25
print('Eligible indexed peers:', r['indexedPeers'], 'records:', len(r['items']))
print('Local:',sum(not t.get('origin') for t in r['items']), 'peer:',sum(bool(t.get('origin')) for t in r['items']))
if r['nextCursor']:
    p=get('/api/v19/hive-search', q=q, limit=25, cursor=r['nextCursor'])
    assert not set(t['id'] for t in p['items']) & set(t['id'] for t in r['items'])
    assert len(p['items'])<=25
print('API canary passed. Browser and live peer playback must still be verified.')
PY
```

An eligible peer count of zero means only local matches are available. Sync a known approved peer using existing admin controls and allow the index time to finish. Confirm peer search and playback via the existing relay, compare against legacy search, verify delists and permission revocation, and monitor storage/CPU/rows-read. Perform the same tests via nullsec.site when appropriate.

## Rollback

Set WASP_V19_HIVE_SEARCH=0 and redeploy. The feature and background indexing stop, and Fast Home uses local indexed search again. New schema is additive; invalidation triggers retain safe consistency if legacy code later updates snapshots. If broader regression persists, restore the previous immutable image and intact current volumes. Do not restore stale metadata solely to disable the feature. Do not drop triggers/tables during an active deployment. Keep v19.3.0 pending until the canary and browser/peer checks pass.
