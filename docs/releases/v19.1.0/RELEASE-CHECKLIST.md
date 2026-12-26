# WASP v19.1.0 — Release Checklist

**State:** SOURCE-TESTED CANDIDATE; **NOT PRODUCTION APPROVED**. Base: exact WASP v19.0.2.

## Implemented
- [x] Read-only FTS5-indexed `GET /api/v19/search` with query matching across local track titles, artists and albums.
- [x] Index readiness gate and explicit opt-in flags (`QUERY_APIS`, `SEARCH_APIS`, `FORCE_LEGACY`).
- [x] Separate non-automatic FTS5 migration/backfill and SQLite write triggers.
- [x] Pagination cursor bounded to 500 candidate records, max page size 50, cursor invalidation on policy or revision changes.
- [x] Delist visibility enforcement and `delisted` status marking.
- [x] Version synchronization across Worker, web assets, admin and mobile-bridge identity.
- [x] Keep legacy full `/api/tracks`, browser search, player, HIVE and scanner unchanged.

## Evidence from isolated tests (not production)
- [x] Focused suite: 52/52 tests passed.
- [x] Full native regression: 606 tests; 572 passed; 34 inherited failures; 0 newly failing tests against known baseline.
- [x] 100k-track in-memory SQLite FTS5 backfill/search fixture and indexed plan verified.
- [x] Worker-level search gates and no-index 503 behavior exercised.
- [x] Query syntax, injection, ranking, missing/malformed cursor, revision/delist invalidation tested.
- [x] FTS5 index updated correctly on insert, metadata update and delete in SQLite.
- [x] Final GitHub ZIP exact-base reconstruction and integrity verified (see manifest).

## Blockers — DO NOT mark verified without evidence
- [ ] Confirm current live Git SHA/installed version and staging parity.
- [ ] Run full isolated Docker/Portainer/Cloudflare Worker integration tests.
- [ ] Test D1 FTS virtual-table migration, backup/restore, read/write quotas, and index build on copied production-scale D1.
- [ ] Verify real desktop/mobile browser and authenticated playback while navigating.
- [ ] Run real HIVE, peer failure, delist, playlist and accounts integration tests.
- [ ] Run 1/10/25/50/100-client load, RAM/CPU/D1 quotas, and 24-hour scanner/storage soak.
- [ ] Rehearse emergency feature disable and previous-image rollback.
- [ ] Triage 34 inherited test failures, especially any critical security/data integrity issues.
- [ ] Capture live `nullsec.site` vs LAN startup/search latency baseline and post-deploy smoke evidence.
- [ ] Obtain release approval for live deployment; record commit, environment and verification results.

## Pre-live checklist
- [ ] Create tested backups of database, media references, Docker state, git commit and environment settings.
- [ ] Leave `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_SEARCH_APIS=0`, `WASP_V19_GROUP_APIS=0`.
- [ ] Use isolated staging for FTS migration; NEVER apply it to live merely by updating source.
- [ ] Check `/api/version`, `/api/v19/status`, music playback/seek, uploads, search, playlists, logins, HIVE, admin, scanner and rollback after any deployment.

## Rollback
1. Disable search with `WASP_V19_SEARCH_APIS=0` and/or `WASP_V19_FORCE_LEGACY=1` (then redeploy settings).
2. If required, redeploy the saved v19.0.2 image or Git SHA with its prior configuration.
3. If optional SQL migration has been applied, do **not** assume code rollback removes FTS triggers or virtual tables. Schema rollback is separate and must preserve tracks and their metadata. Restore a verified database backup only after reviewing intervening user changes.
