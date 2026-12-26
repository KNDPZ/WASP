# v19.1.1a — Production-only activation runbook

## SAFETY DECISION
This is your **only production system**. This runbook cannot certify zero downtime or perform migrations safely without a recoverable database copy and an off-production test. The ZIP contains **no** automatic migrations, activation or user-visible fast-mode switch. Obtain a temporary isolated D1/SQLite clone or local Docker test using a copy of data before running the optional v19.0.2 and v19.1.0 SQL migrations.

## Phase 0 — Backup and observability (NO flag changes)
- [ ] Record `/api/version` and `/api/v19/status` response and GitHub `main` commit SHA.
- [ ] Preserve the *currently running* Docker image digest/tag and deployment stack, and confirm the image can be restarted if the next deploy fails.
- [ ] Preserve Portainer environment and all music/upload/state volume mappings; **never** use `docker compose down -v`.
- [ ] Confirm D1 vs local Wrangler SQLite used by this specific instance. The Dockerized copy and Cloudflare D1 are distinct unless connected explicitly.
- [ ] If D1, obtain a Time Travel bookmark / verified backup and test restore to an isolated database. FTS virtual-table exports and import support differ; check the current Cloudflare D1 documentation, and test recovery instead of trusting a dump alone.
- [ ] Record baseline `nullsec.site` first usable Home, search latency, audio-start latency, free RAM, D1 read budget and /api/tracks transfer, preferably at off-peak.

## Phase 1 — Read-only preflight on v19.1.1a (still LEGACY)
Keep:
```
WASP_V19_FORCE_LEGACY=1
WASP_V19_QUERY_APIS=0
WASP_V19_GROUP_APIS=0
WASP_V19_SEARCH_APIS=0
WASP_V19_FAST_HOME=0
```
- [ ] Deploy **code only**, with those flags unchanged and all data mounts preserved.
- [ ] Run `node scripts/v19_activation_probe.mjs http://nullsec.site:8080` from your trusted workstation. It uses only three credential-free GETs.
- [ ] Sign into WASP admin, then **in the same signed-in browser** visit `http://nullsec.site:8080/api/admin/v19/readiness` and read the result; do not post it if it contains private deployment information (the report itself is designed to omit secrets).
- [ ] Confirm guests get HTTP 403, admin gets 200. A 503 means stop and inspect the deployed app/database.
- [ ] Check `database.catalogueIndexes.installed` and `database.searchIndex.installed`. If either is false, **STOP**.
- [ ] Even when `structureReadyForControlledTests` is true, the report intentionally says `productionApproved:false`. That is not a bug.

## Phase 2 — Database validation (only on isolated copy first)
- [ ] Verify real data parity, delisted-song omission, 10 representative search queries (including accents and non-English names), and 100- and 10k-track browse/retrieval patterns.
- [ ] Verify all four FTS objects, backfill marker, inserted/renamed/deleted-track FTS trigger behavior, and planned migration handling with the copied database.
- [ ] Measure index migration/backfill time, D1 rows read/written, CPU, WAL/storage growth and actual search response latencies.
- [ ] Restore your **copy** from backup and verify playback metadata/playlist counts; test application code rollback while indexes remain present.
- [ ] If the live database lacks indexes, do **not** apply `scripts/v19_0_2_index_migration.sql` or `migrations/v19_1_0_fts_search.sql` to live until the above tests pass and a maintenance window is approved.

## Phase 3 — API canary (browser still LEGACY)
Only after Phase 2 passes and recovery is proven, test the following changes in a supervised maintenance window:

```
WASP_V19_FORCE_LEGACY=0
WASP_V19_QUERY_APIS=1
WASP_V19_GROUP_APIS=0
WASP_V19_SEARCH_APIS=0
WASP_V19_FAST_HOME=0
```
- [ ] After the necessary configuration redeploy, verify `/api/v19/capabilities` returns HTTP 200 and `resources.bootstrap=true`.
- [ ] Verify `/api/v19/bootstrap?limit=12`, `/api/v19/tracks?limit=25`, `/api/v19/resolve?id=<known-valid-ID>` and delist restrictions with authorized test records. The normal browser still uses the legacy loader.
- [ ] Check D1 read quotas, playback and music scanner logs. If any anomaly: reset `WASP_V19_FORCE_LEGACY=1` immediately.
- [ ] **Only if FTS index is fully validated**, set `WASP_V19_SEARCH_APIS=1`, leave FAST_HOME=0, verify `/api/v19/capabilities` shows search ready and test `/api/v19/search?q=<term>&limit=25` against known records and delists.

## Phase 4 — Fast Home canary and functional verification
- [ ] Only with actual indexed search working, set `WASP_V19_FAST_HOME=1` in the maintenance window. This switch affects normal browser visits, so announce the window, preserve previous settings and monitor active listeners.
- [ ] Open a new browser session. In DevTools Network verify Home loads with **no initial `/api/tracks` request**.
- [ ] Verify every visible song plays; seek, next/previous, shuffle, queue restoration up to 12 IDs, longer queue legacy fallback, search while music plays, recently added, playlist click, profile login/logout and HIVE navigation.
- [ ] Check guest/registered/admin and a narrow mobile browser, plus an older WASP Mobile client. Verify delists and private playlists remain protected.
- [ ] Exercise `?wasp_fast=0` to force browser legacy; verify audio remains intact. If failed, disable `WASP_V19_FAST_HOME` or restore `FORCE_LEGACY=1`.
- [ ] Measure first usable Home, audio start, P95 search, CPU/RAM/D1 usage and Tailscale/AWS bridge latency. Require no regression in the critical paths. Conduct 1/10/25/50/100-client tests only on an isolated copy or carefully arranged maintenance window with consent and resource limits.
- [ ] A running production system with no separate staging cannot legitimately claim soak/rollback rehearsals were completed merely from source tests.

## Stop / rollback triggers
Any unauthorized track, wrong playlist/account data, inaccessible tracks, missing audio, repeated music scans, error increase, D1 quota escalation, OOM, startup stalls, or inability to restore the previous image => **STOP**, disable Fast Home/search or restore `WASP_V19_FORCE_LEGACY=1`, revert code to previous image/commit if needed. Preserve D1 user changes; never restore an old database snapshot without accounting for them.

## Reference: official D1 docs
- https://developers.cloudflare.com/d1/reference/time-travel/
- https://developers.cloudflare.com/d1/best-practices/import-export-data/
- https://developers.cloudflare.com/changelog/post/2026-11-12-d1-export-virtual-tables/
