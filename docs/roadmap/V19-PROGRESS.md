# WASP v19 — Release Roadmap & Production Status

**Updated:** December 28, 2026 (Asia/Manila). **Production:** user-confirmed WASP **v19.1.1b** (`nullsec.site:8080`), with indexed FTS search, Query APIs and Fast Home enabled, `GROUP_APIS=0` and legacy fallback retained. **Development candidate:** v19.2.0 Stage 1, NOT deployed.

| Milestone | Progress | Production evidence / next gate |
|---|---|---|
| v19.0.0 — performance observability/kill switches | Released in cumulative v19 code | Local status and flags verified; long-run P95 incomplete |
| v19.0.1 — paginated query APIs | Operational | 27 ms bootstrap, 14 ms tracks, 15 ms playlists localhost; two distinct pages tested |
| v19.0.2 — catalogue indexes | Installed | Production 150,043-track migration, FTS/index integrity passed |
| v19.1.0 — FTS5 indexed search | Operational | Live indexed search sample 23 ms localhost, ten results; delist search test later inconclusive after rules intentionally removed |
| v19.1.1b — Fast Home + admin readiness | Operational | User reports Home loads quickly; previous legacy features 8/8 passed; detailed bridge startup/queue soak still pending |
| **v19.2.0 Stage 1 — progressive server playlists** | **Source candidate** | First 50 playlist summaries, 50 local playlist songs per page; API and UI source tests, browser/production verification pending |
| v19.2.x Stage 2 — artists, albums, recent/most-listened progressive pages | Pending | Indexed grouping and detail routes; preserve HIVE and delist/artist identity rules |
| v19.2.1 — HIVE federated fast index/search | Pending | Peer outages, duplicate IDs, policy, source origin validation |
| v19.3.0 — browser delta cache | Pending | Per-account, policy invalidation, stale cache/eviction/rollback |
| v19.3.1 — artwork/bridge/network polish | Pending | AWS/Tailscale latency, performance under concurrency and storage limits |

## Mandatory release gates
- Maintain accurate checklists, tests, inherited failures, backups, Docker image archive and rollback instructions in each release.
- Never treat source tests as live validation, and never overwrite current production state or music mounts just to test a version.
- Perform real browser playback, queue restore, login, private playlists, HIVE and delist tests, plus AWS/Tailscale and resource benchmarks, before activating new experimental flags.
- Rehearse feature-off rollback without old DB restore. All major releases start with new opt-in features **OFF**.

## Non-blocking issue ledger (lower priority unless security/data loss)
- **P2 / tracked:** `/#playlists` currently triggers full local+HIVE catalogue under v19.1.1b. v19.2.0 Stage 1 addresses local server playlists; HIVE/user playlist legacy fallback remains.
- **P2 / tracked:** Long queue/full-playlist playback still uses legacy complete catalogue to avoid truncation. Optimize in progressive stage after playlist metadata parity.
- **P2 / tracked:** Fast Home's local-only presentation and deeper artist/album/recent navigation still fall back to full library. Address in roadmap order.
- **P3 / monitor:** Single Caddy `broken pipe` for interrupted `/api/tracks` response; no database error proven.
- **P3 / monitor:** Transient 135.55% CPU snapshot later fell to 7.67% (RAM ~1.27 GiB); scanner/log metrics remain worth periodic observation.
- **Security gate / open:** Full positive Indexed Search delist test not completed because user intentionally removed test rules. Restore test rule **only on isolated copy**, confirm guest/peer/query/search filtering before wider rollout.
- **Privacy gate / open:** Guest private-playlist route redirects to Home and public playlist route opens, but raw private API access still needs separate guest/authenticated verification.
- **Known debt:** 34 inherited Node regression failures remain listed; review critical failures before production approval.

Issue ledger is subordinate to the v19 roadmap, **except** safety, privacy, unauthorized access, data loss, scanner stability or production-breaking failures, which are blocking.
