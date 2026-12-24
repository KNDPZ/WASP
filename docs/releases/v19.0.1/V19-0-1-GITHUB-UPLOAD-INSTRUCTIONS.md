# WASP v19.0.1 — Safe GitHub Update Instructions

**This update is for an exact v19.0.0 code baseline.** It is source-tested only. Do not consider it production-approved until the staging/rollback/production acceptance checklist is completed.

## 1. Before changing any live server

1. On the installed WASP instance, check `/api/version`. Record its version and actual build SHA. Do not assume the live image runs the latest repository commit.
2. Save the current Docker image and digest, repository commit SHA, Portainer stack environment, mounts, data volume snapshot and read-only music mount paths. Do not change, remount, rescan or clear music.
3. Confirm the GitHub repository files match v19.0.0; if `main` has since advanced, rebase/compare rather than overwriting changes.
4. Prepare an isolated Docker or Cloudflare Worker environment using synthetic database fixtures. Never connect tests to writable production music or data.

## 2. Upload to GitHub (no PowerShell required)

1. Extract `WASP-v19.0.1-GITHUB-UPDATE-ROOT-READY.zip` into a versioned local folder.
2. Copy the extracted files into the matching folders of `KNDPZ/WASP`, preserving root paths, `docs/releases/v19.0.1/` and `docs/roadmap/`.
3. Review the diff against v19.0.0. No legacy API, audio implementation, scanner, DB schema or media mount should have changed.
4. Create an isolated staging branch and test the GitHub Action **WASP v19 release validation**. A green test workflow alone is NOT enough for production.
5. Build an immutable staging Docker image, run browser and DB tests, and rehearse rollback. Only after acceptance and operator approval should you push to any branch that auto-deploys to production.

## 3. Default configuration (do not enable experimental endpoints on the live server)

- `WASP_V19_FORCE_LEGACY=1` (**default**): old loader is always used and new experimental catalogue APIs return 404.
- `WASP_V19_QUERY_APIS=0` (**default**): new query endpoints disabled, even when the broader legacy switch is off.
- `WASP_V19_PERF_ENABLED=0` (**default**): no Server-Timing headers.

These environment values propagate through Docker compose and `docker/start.sh`. No database migration or music scan is required by this update.

## 4. Staging-only exploratory API checks

Only on an **isolated** environment, set BOTH `WASP_V19_FORCE_LEGACY=0` and `WASP_V19_QUERY_APIS=1`, restart the staging worker, then verify:

- `GET /api/v19/status` -> `features.queryApis.enabled=true`; `mode=legacy` because the UI still uses legacy loading.
- `GET /api/v19/capabilities` -> server-side search `available=false`.
- `GET /api/v19/bootstrap` -> at most 12 local tracks and 8 server playlist summaries.
- `GET /api/v19/tracks?limit=5` -> at most five tracks and a `nextCursor`; follow the nextCursor to the next page.
- `GET /api/v19/playlists?limit=5` -> server playlists only, not account-private playlists.
- `GET /api/v19/artists?limit=5` and `GET /api/v19/albums?limit=5` -> shadow-only and not yet D1 optimized.
- Modify a **test-only** catalogue revision or delist rule and verify an old cursor gives HTTP 409.
- With both flags restored to safe defaults, all endpoints except `/api/v19/status` return 404; `/api/tracks` remains functional.

## 5. Mandatory production acceptance

Run the `RELEASE-CHECKLIST.md` gates, including real-D1 budgets, streaming while API checks run, no full scan after Docker restart, tests with guest/user/admin and hidden delisted tracks, 100k tracks, offline peers and rollback rehearsal. Record measured nullsec.site versus LAN timings. Do not run heavy artist/album queries on production until v19.0.2 indexes have been validated.

## 6. Rollback

1. Keep `WASP_V19_FORCE_LEGACY=1` and `WASP_V19_QUERY_APIS=0`.
2. If actual version 19.0.1 code causes a regression, redeploy the saved v19.0.0 immutable Docker image/commit with **the same volumes and database**. There is no new v19.0.1 migration to reverse.
3. Verify `/api/version`, `/api/tracks`, normal song playback/seek, user session, playlists, guest profile and delist enforcement. Do not use `docker compose down -v`.
