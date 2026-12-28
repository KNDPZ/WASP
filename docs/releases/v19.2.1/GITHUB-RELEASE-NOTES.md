# WASP v19.2.1 — HIVE Fast and Federated Indexing

**Base** — exact v19.2.0b Stage 3 full source. **Type** — optional performance candidate. Default OFF. No production deployment or activation was performed.

## What's new

- Bounded indexed search over local songs and saved HIVE peer metadata, without downloading the entire catalogue or making live upstream requests during search.
- Incremental per-shard FTS indexing with transactional invalidation, stale-generation protection, and origin-specific identity.
- Registered peer permissions, local delists, source restrictions, current health and snapshot readiness checks, revision-aware cursors and no-store responses.
- Fast Home search integrates peer results, retains existing relay routing, and provides local/full-library fallback.
- Independent default-off HIVE Search flag, status/capabilities diagnostics, admin readiness counters, and additive operator migration.
- v19.2.0b progressive features, previous releases, music mounts, default home slides and player architecture preserved. Version metadata and asset keys synchronized.

## Evidence

The complete offline regression comparison against the exact baseline produced 623 passes and the same 34 inherited failures (657 tests total). Baseline had 616 passes and 34 failures (650 tests total). Seven focused tests cover indexing, permissions, delists, peer identity, paging, malformed input, race protection and a 100,000-record synthetic catalogue. No new failing test names. No real browser, Wrangler/D1 production adapter, live relay, load/soak, or live migration validation yet.

Stage 3 user's live API canary passed for artist tracks (24), album tracks (4) and recent tracks (25). Browser acceptance remains open.

## Rollout

Follow DEPLOYMENT-INSTRUCTIONS.md. Back up the actual running database and deployment. Install with HIVE_SEARCH=0, apply additive SQL only in maintenance, confirm baseline browsing and playback, then enable and monitor backfill. Set HIVE_SEARCH=0 and redeploy on any regression. The original v19 roadmap continues to v19.3.0 only after HIVE acceptance.

## Limitations

Cached public snapshots only. Sources without suitable snapshots, unhealthy sources, the existing 6,000-track/8 MB legacy sync ceilings, second-hop federation, and unsupported records use the established legacy fallback. Results are bounded and may be short; local/peer ranks are separate. See feature guide and issue ledger for details.
