# v19.2.0b — GitHub/Portainer deployment and rollback

**Use GitHub upload, no PowerShell.** Confirm KNDPZ/WASP source currently corresponds exactly to v19.2.0a Stage 2, then upload the changes-only ZIP preserving relative paths (or use the full-source ZIP as the entire repository root). Commit and run tests/CI before deployment; do not overwrite unrelated work.

1. Preserve existing Portainer volume/bind mappings, compose file, stack environment, immutable image and fresh WAL-consistent database backup.
2. In Portainer set `WASP_V19_PROGRESSIVE_DETAILS=0`, retaining the already verified settings `FORCE_LEGACY=0`, `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1`, `PROGRESSIVE_BROWSE=1`, `PROGRESSIVE_GROUPS=1`, `GROUP_APIS=0`.
3. Rebuild/deploy the new source image and verify `/api/v19/status` release 19.2.0b; the new `progressiveDetails.enabled` must be **false**.
4. Once Stage 1/2 and playback are confirmed, in a quiet maintenance period change **only** `WASP_V19_PROGRESSIVE_DETAILS=1`, Save & Redeploy without pruning or pulling unrelated images. Check `/api/v19/capabilities`: `resources.progressiveDetails=true` and `resources.artistTracks=true`/`albumTracks=true`.
5. GET `/api/v19/artist-tracks?artist=<urlencoded-known-name>&limit=25`, `/api/v19/album-tracks?artist=<name>&album=<album>&limit=50`, and `/api/v19/tracks?limit=25`. Verify page count, cursors and delist behavior without posting private identities. Open Home, Artists, Albums, local detail routes and Recently Added while music plays. Confirm rich FULL HIVE detail fallback works.
6. If any regression or data/privacy leak occurs, set `PROGRESSIVE_DETAILS=0` and redeploy. If broader issues appear disable Stage 2/1/fast path independently, preserving the database; restore the previous image only if necessary. Do not run a migration or restore stale user records simply to disable this feature.

Note: normal administrator readiness will still report `productionApproved:false` until manual acceptance; the flag does not alter it.
