# WASP v18.9.2a — Scanner Startup & RAM Stability Hotfix

**Scope:** Docker gateway only. Based on v18.9.2. No nested music folders, UI redesign, storage migration, database migration, or track ID changes.

## What changed

- Existing valid cached tracks restore at startup as before.
- Startup and five-minute background music scans are **disabled by default**, so rebooting does not begin another 40,823-file `/music` index job.
- Automatic scans can be explicitly restored by setting Docker environment variable `WASP_MUSIC_AUTO_SCAN=1`. The default (unset or `0`) is **manual-only**.
- **Admin → Music collection → Music Folders → Refresh** remains functional. A manual scan of `/music` can still be expensive. Do not press it until RAM has settled.
- Embedded album-art bytes are **not cached during file indexing**. The `hasCover` metadata remains available; artwork loads on demand.
- Requested embedded artwork is stored in a byte-bounded least-recently-used cache. Default budget: **128 MiB**; tune with `WASP_COVER_CACHE_MB=16` to `256` (MiB).

## Important trade-off

With automatic scanning disabled, **new, modified and removed files are not automatically reconciled in the index**. Registered roots with completed caches remain playable. Uncached directories (including any previously incomplete `/music` scan) must be scanned manually when safe. Tracks referenced by an old cache still require their actual files to exist on disk to play. This is a server-stability hotfix, **not** a complete resumable-checkpoint implementation.

Automatic polling for queued SHA-256 fingerprint jobs is also paused in manual-only mode (because a fingerprint job initiates a full folder scan). Explicit administrator-initiated hash scans and registering a new folder can still initiate scans; avoid them during recovery.

## Production deployment notes

1. Preserve all existing Docker bind mounts, the `/app/.wrangler/state` Docker volume, and the current music directory structures.
2. Apply the `WASP-v18.9.2a-from-v18.9.2.patch` to the exact v18.9.2 repository through the included PowerShell installer.
3. Commit and push the repository update.
4. **Rebuild the `wasp-v16:staging` image**, then recreate/update the existing Portainer `wasp` stack. A container restart **without rebuilding the image** will not install this fix.
5. Verify the gateway logs contain `WASP music scanner: automatic startup and periodic scans disabled`.
6. Verify `WASP playback cache restored:` and memory usage after startup. Do not manually refresh `/music` until resource usage is stable.

For a strict explicit Docker setting, set `WASP_MUSIC_AUTO_SCAN=0` in the `wasp` service environment before rebuilding. The code already defaults to `0` if unset.

**No default content changes**: music paths, playlist data, shared peers, persisted index format, Worker D1 schema, and existing index snapshots are untouched by this patch.

## Validation

- `node --check docker/gateway.mjs`
- `node --test tests/v18_9_2a_scanner_stability.test.mjs` (3 focused tests)

Offline tests verify scanner scheduling policy, bounded cache eviction accounting, and that indexing an MP3 with embedded art doesn't retain the image data. Production end-to-end Docker + Worker tests are **not** included; confirm the behavior on a staging container before broadly enabling auto scans.

## Rollback

Use `git revert <hotfix-commit>` and rebuild/redeploy the Docker image, preserving volumes. Note that rolling back restores the unconditional background scanning behavior, so keep the affected app stopped if memory exhaustion returns.
