# WASP v19.0.2 — Catalogue Indexing & Shadow Validation

**Base:** WASP v19.0.1 (exact-base patch). **Status:** Source-tested release candidate, not production-approved.  
**Deployment behavior:** Legacy loading remains active; experimental query and grouping APIs remain disabled by default.

## What's new

- **Opt-in, non-destructive SQL indexes:** Added an operator-run migration file `scripts/v19_0_2_index_migration.sql` with two composite indexes for newest-track keyset paging and normalized artist/album grouping. No schema alteration runs automatically during WASP initialization, startup, scanning, or any API request.
- **Indexed-API safety gate:** Artist and album group APIs now require both the general v19 API opt-in and the separate `WASP_V19_GROUP_APIS=1` opt-in. The Worker also verifies both indexes exist before executing those grouped queries. When disabled, routes respond with 404; when enabled without indexes, they respond with a controlled 503.
- **Accurate API capabilities:** `/api/v19/capabilities` no longer claims artist/album grouping is ready unless the separate feature flag is enabled and the required indexes exist.
- **Offline shadow parity audit:** Added an isolated SQLite audit comparing artist/album grouped results with an independent reference aggregation and examining the optimizer's group-index usage. The audit is offline only; no expensive D1 shadow scan is scheduled or exposed over HTTP.
- **GitHub safety coverage:** Added index checks, missing-index/disabled-flag integration tests, group pagination/delist tests, and an indexed SQLite query-plan fixture to the release validation workflow.
- **Version consistency and roadmap:** All visible build/version labels are updated to v19.0.2. Added a release checklist, validation record, migration guidance and updated v19 milestones.

## What does NOT change

- `/api/tracks`, the normal browser startup flow, existing audio and player controls, HIVE peers, Mobile compatibility, user profiles, playlists, delist policies and scan-cache behavior remain on the legacy paths.
- No full music-library scan, music-file migration, background index creation, table replacement or database reset is introduced by the application update.
- No demonstrated startup-speed improvement is claimed. v19.1.x will connect these query APIs to the browser after staging validation.

## Flags and migration policy

```env
WASP_V19_FORCE_LEGACY=1
WASP_V19_QUERY_APIS=0
WASP_V19_GROUP_APIS=0
```

Keep these defaults for the live server. Only in an isolated staging environment, after applying the separate SQL migration to a backed-up database, may the operator set `WASP_V19_FORCE_LEGACY=0`, `WASP_V19_QUERY_APIS=1`, and `WASP_V19_GROUP_APIS=1` to test the new grouped APIs. Index creation can consume D1 writes/CPU and may temporarily slow requests; never assume it is free or safe under live traffic.

## Test evidence

- 31/31 focused v19 tests passed before release packaging.
- Full Node differential regression suite: **597 total; 563 passed; 34 pre-existing failures; 0 newly failing tests** relative to the reviewed v18.10.5c failure-name baseline. Those 34 failures remain unresolved and require classification.
- 20,000-track isolated SQLite grouping/pagination/query-plan tests passed.
- 100,000-track isolated SQLite shadow fixture passed: 100 artist groups and 100 album groups matched reference results; the optimizer used the new expression index.
- Worker handler exercised with missing, disabled, and installed index cases using a local SQLite-backed adapter.
- Syntax and shell checks passed.
- **Not tested:** actual Cloudflare D1 production-scale query/rows-read budget, full Docker and browser playback integration, AWS/Tailscale soak, concurrent 100-user load, live scanner restart behavior, or complete rollback rehearsal.

## Installation and rollback

1. Confirm installed source is exactly v19.0.1 and preserve its Git SHA/image, Portainer env, Docker mounts and persisted data. Do not apply this changes-only ZIP over a different source baseline.
2. Apply the ZIP to corresponding repository-relative paths, commit/push and run GitHub Actions. Keep all feature flags at safe defaults.
3. Test on isolated Docker/Worker staging before authorizing the production rebuild. Do **not** apply the SQL index migration to live D1 as part of this release by default.
4. Complete the checklist in `docs/releases/v19.0.2/RELEASE-CHECKLIST.md` and measure real D1 read/write budgets, user/guest playback, HIVE, delists, scanner and rollback.
5. If any issue occurs, restore the previous v19.0.1 image/commit with legacy flags active. The optional new indexes do not require immediate removal for code rollback; use a separately reviewed D1 migration only if they need to be removed.

**No live deployment, GitHub push or production database migration was performed by this release package.**
