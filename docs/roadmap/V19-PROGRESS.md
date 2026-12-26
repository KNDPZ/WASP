# WASP v19 — Living Roadmap and Release Safety Status

**Updated:** 2026-12-27. **Production baseline last user-confirmed:** v19.1.1 legacy mode, query/FTS/Fast Home disabled.  
**Current candidate:** v19.1.1a, source-tested activation diagnostics; not deployed or activated.

| Version | Milestone | Development | Production verification |
|---|---|---|---|
| v19.0.0 | Performance metrics and kill switches | Source implemented | Not independently confirmed in live environment |
| v19.0.1 | Paginated catalogue API | Source implemented | Deployed in v19.1.1 build but disabled; D1 costs unverified |
| v19.0.2 | Catalogue expression indexes | Source implemented | Actual index migration not verified |
| v19.1.0 | FTS5 server-side search | Source implemented | Actual FTS backfill not verified, disabled |
| v19.1.1 | Fast Home and independent playback | Source implemented | User-confirmed production is v19.1.1, legacy mode; Fast Home disabled |
| **v19.1.1a** | **Admin-only read-only activation diagnostics and operator runbook** | **Source implemented; source tests completed** | **NOT DEPLOYED; not production-approved** |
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

**Next product milestone:** v19.2.0 — Progressive Browsing, only after credible v19.1.1 activation verification. The production operator has not confirmed any live feature activation.
