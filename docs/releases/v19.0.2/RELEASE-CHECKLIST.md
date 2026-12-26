# WASP v19.0.2 — Release checklist

**Status: SOURCE-TESTED CANDIDATE. NOT LIVE VERIFIED / NOT PRODUCTION-APPROVED.**

## Implementation
- [x] Index definitions and separate, explicit non-destructive SQL migration delivered.
- [x] Add disabled-by-default `WASP_V19_GROUP_APIS` flag in Compose, Docker runtime and example environment.
- [x] Keep `WASP_V19_FORCE_LEGACY=1` and `WASP_V19_QUERY_APIS=0` defaults.
- [x] Group endpoints refuse to query when disabled or indexes missing; capabilities reflect readiness.
- [x] Add isolated offline shadow comparator and query-plan fixture.
- [x] Preserve legacy `/api/tracks`, playback, scans, delists and API compatibility.
- [x] Include version-synced web/admin, release docs, roadmap and exact-base update manifest.

## Tests and evidence
- [x] Focused v19 tests: 31/31 passed (initial pass; additionally re-run in final gate).
- [x] Full Node tests: 597 total, 563 pass, 34 existing fail, **0 new failure names** per baseline gate.
- [x] 20k track SQLite: group paging, delists, missing-index API behavior and index-aware EXPLAIN.
- [x] 100k track offline shadow fixture: independent artist/album group counts match; index used.
- [x] Worker handler: both flags off, group flag on without index, and indexed route exercised.
- [x] Syntax and shell checks.
- [ ] Real D1 50k–100k benchmark: rows-read, rows-written, query time and index build latency.
- [ ] Docker/Cloudflare full integration and secure user/guest/admin browser playback tests.
- [ ] Actual `nullsec.site` vs LAN startup performance benchmark; no speed increase yet expected.
- [ ] 1/10/25/50/100 user concurrency, HIVE offline peer, and 30-minute soak.
- [ ] Portainer/ZimaOS resource, volume, scanner restart, and no-rescan verification.
- [ ] Inventory/classify 34 pre-existing failures; ensure no critical unresolved issues.
- [ ] Rehearse rollback to v19.0.1 with data intact on a staging clone.

## Operator's pre-live checklist
- [ ] Verify GitHub main and deployed exact commit SHA, backup prior image/commit.
- [ ] Back up D1/SQLite and persistent Docker data, Portainer stack env and music mount mappings.
- [ ] Keep all v19 feature flags disabled on live; verify status endpoint and readiness.
- [ ] In a **separate staging database**, run `scripts/v19_0_2_index_migration.sql` off-peak; record D1 cost.
- [ ] Confirm guest delist visibility and private playlists never leak from new APIs.
- [ ] Verify slow query safeguards before considering `WASP_V19_GROUP_APIS=1` in any shared environment.
- [ ] Pass staging Docker+Cloudflare smoke, load, rollback and QA review.
- [ ] Approve or reject production deployment using measured evidence. **Not approved yet**.

## After deployment (NOT EXECUTED)
- [ ] `/api/version` returns 19.0.2 and correct installed SHA.
- [ ] `/api/v19/status` confirms forceLegacy=true, queryApis/groupedApis disabled.
- [ ] Song play, pause, seeking, queue, local/peer playback and mobile clients work.
- [ ] Home, search, albums, playlists, public profiles, guest privacy and delists work.
- [ ] No unexpected rescan, reboot loop, CPU/RAM spike, D1 quota increase or boot-storage growth.
- [ ] Compare network/api/startup metrics against the v19.0.1 baseline.
- [ ] Keep previous image and rollback plan available during monitoring.

**Stop and roll back** on playback loss, cache policy leak, unexplained full scan, new critical failures, 5xx surge, memory or database budget overruns.
