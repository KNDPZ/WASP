# WASP v19.1.0 — Local Validation Report

**Date:** 2026-12-26 (Asia/Manila). **Base package:** WASP v19.0.2 full source. **Result:** SOURCE-TESTED RELEASE CANDIDATE, not live-approved.

## Tested and passed

1. New FTS5 search tests — 9/9 passed: default-off API gate; absent/partial migration failure; title/artist/album relevance; hidden/marked delists; bounded cursor paging; invalidation on revision/delist/query changes; malformed/injected FTS query; index trigger update/insert/delete; Worker handler feature gates; SQLite query plan.
2. Focused v19/startup/boot suite — 52/52 passed.
3. Full native Node test regression gate — 606 tests: **572 passed, 34 inherited failures, 0 newly failing names** compared with reviewed v18.10.5c baseline. Existing 34 remain unresolved; the gate does not certify a universally green suite.
4. In-memory 100,000-track fixture — 1,000 matching sample records; SQLite planner showed FTS5 virtual-index scan + integer rowid lookup. Measured **P50 3.15 ms / P95 12.60 ms** across 25 local fixture searches, with 234.5 ms local FTS backfill and 266.5 ms local bulk insert (not transferable to D1 production).
5. JavaScript syntax, Docker entrypoint shell syntax, version sync and generated docs build verified.
6. The GitHub update's file-level exact-base reconstruction and archive integrity are verified during final packaging; see release manifest.

## Not tested and not claimed

- Cloudflare D1 real FTS5 virtual table migration costs, `rows_read`, `rows_written`, or D1 query timings.
- FTS5 export/import/restore safety for this user's D1 account.
- Isolated Docker/container startup, Portainer rollout, authenticated browser and real playback smoke tests.
- AWS bridge/Tailscale latency, 100-concurrent-client load, 24-hour resource soak and scanner restarts.
- HIVE federation search (intentionally not shipped), mobile APK integration (not changed), production policy and rollback rehearsal.

## Release gates

See `docs/releases/v19.1.0/RELEASE-CHECKLIST.md` and `docs/roadmap/V19-PROGRESS.md`. The new API must remain disabled on production. Do not run the optional SQL migration against live D1 until staging backup, D1 quota and rollback tests have passed.
