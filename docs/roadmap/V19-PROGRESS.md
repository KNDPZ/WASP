# WASP v19 — Living Roadmap and Release Safety Status

**Updated:** 2026-12-27. **Production baseline last user-confirmed:** v19.1.1 legacy mode, query/FTS/Fast Home disabled.  
**Current candidate:** v19.1.1b, source-tested readiness-query hotfix; no activation or migration. **Production note (user-provided):** `/api/admin/v19/readiness` returned `{"error":"Unsupported parameters"}`; live version not independently verified.

| Version | Milestone | Development | Production verification |
|---|---|---|---|
| v19.0.0 | Performance metrics and kill switches | Source implemented | Not independently confirmed in live environment |
| v19.0.1 | Paginated catalogue API | Source implemented | Deployed in v19.1.1 build but disabled; D1 costs unverified |
| v19.0.2 | Catalogue expression indexes | Source implemented | Actual index migration not verified |
| v19.1.0 | FTS5 server-side search | Source implemented | Actual FTS backfill not verified, disabled |
| v19.1.1 | Fast Home and independent playback | Source implemented | User-confirmed production is v19.1.1, legacy mode; Fast Home disabled |
| v19.1.1a | Admin-only read-only activation diagnostics and operator runbook | Source implemented | User reports `Unsupported parameters` at readiness URL; deployed version not independently confirmed |
| **v19.1.1b** | **Ignore extraneous readiness URL parameters, preserve administrator-only access** | **Code complete; 83 focused tests passing and 596/630 full regression (34 inherited)** | **Not verified on production; feature activation remains blocked** |
| v19.2.0 | Progressive artists/albums/tracks/playlists | Not started | Pending activation gates |
| v19.2.1 | HIVE indexing and federated search | Not started | Pending |
| v19.3.0 | Revision-aware browser cache/delta | Not started | Pending |
| v19.3.1 | Artwork/network optimization and stability | Not started | Pending |

## Activation and operational debt (must not silently disappear)
- [ ] Confirm actual database type(s): Cloudflare D1 versus local Docker SQLite; these are not the same just because the UI is reachable through nullsec.site.
- [ ] Demonstrate a restorable database backup and previous Docker image; prove FTS export/import procedure on temporary data copy.
- [ ] Readiness index checks, search/backfill integrity, D1 read/write quota and large-library performance.
- [ ] Restore sessions, delist policy, HIVE fallback, long queues, favorites, playlists, profiles and full playback in real browsers.
- [ ] Test 1/10/25/50/100 concurrent listeners and sustained scanner stability without unnecessary rescans or boot-drive growth.
- [ ] Classify the 34 inherited regression failures.
- [ ] Prove rollout/rollback to previous build and FORCE_LEGACY setting; avoid stale D1 restore that drops user writes.
- [ ] Record actual P50/P95 first playable Home, search and audio startup for LAN and nullsec.site; ensure improvements, not merely quicker hiding of loader.

**Immediate gate:** Deploy query hotfix only after version and rollback checks, obtain actual admin-only read-only index report, and verify database backups. No index migrations or Fast Home activation yet.

**Next product milestone:** v19.2.0 — Progressive Browsing, only after credible v19.1.1 activation verification. The production operator has not confirmed any live feature activation.
