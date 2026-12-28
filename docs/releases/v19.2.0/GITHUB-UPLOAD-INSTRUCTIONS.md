# WASP v19.2.0 — GitHub installation (no PowerShell)

1. Confirm your GitHub repository `KNDPZ/WASP` working tree matches **the exact v19.1.1b source version** supplied in the earlier full package. Do not blindly apply to an unknown HEAD.
2. On a new branch, extract `WASP-v19.2.0-STAGE1-GITHUB-UPDATE-ROOT-READY.zip` directly into the project root. This changes only listed source, tests and release docs. Alternatively use the full-source ZIP on a fresh branch, not over an active unknown tree.
3. Confirm the diff contains only expected files. Run `node scripts/sync-version.mjs`, `node scripts/build-docs.mjs`, `node --test tests/v19_2_0_progressive_playlists.test.mjs` and `node scripts/check-v19-regressions.mjs`.
4. Open a PR, review, merge only after checks. If Portainer automatically deploys GitHub commits, do not merge into its watched production branch until a maintenance window and recovery preflight are ready.
5. Keep `WASP_V19_PROGRESSIVE_BROWSE=0` on first release image. Preserve `WASP_V19_FAST_HOME=1`, `WASP_V19_QUERY_APIS=1`, `WASP_V19_SEARCH_APIS=1`, `WASP_V19_GROUP_APIS=0` if those settings remain validated; preserve all existing values and mounts.
6. Rebuild the Docker image rather than merely restarting an old image. Use the exact deployed tag/SHA for recovery. Never erase the persistent `.wrangler` state volume.
7. On a supervised isolated/maintenance test, change only the new flag to `1`, redeploy and verify `GET /api/v19/status` shows `progressiveBrowse.enabled=true`, and capabilities report `resources.progressiveBrowse=true`.
8. Open Home, Server Playlists, long local playlist, HIVE playlist, and private playlist while music plays; check that local playlist pages avoid initial `/api/tracks`. Test `?wasp_fast=0` and server rollback by setting the new flag back to zero.

**No direct GitHub upload or production deployment has been performed by this artifact build.**
