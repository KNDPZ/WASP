# WASP v19 — Living roadmap and release gates

**Updated:** 2026-12-26. **Current candidate:** v19.1.0 SOURCE-TESTED; not deployed or production-approved.

| Version | Goal | Verified development status | Remaining release gates |
|---|---|---|---|
| v19.0.0 | Performance timing and safety switches | Source complete; deployment unverified | Docker/browser/rollback, real timing baseline |
| v19.0.1 | Additive paginated APIs | Source complete; deployment unverified | D1 query budget and staging parity |
| v19.0.2 | Catalogue indexing and shadow parity | Source complete; 100k fixture | Real D1 indexing cost and staging rollback |
| **v19.1.0** | **Indexed server-side local search** | **Source complete**; 52 focused tests passed, 100k FTS5 fixture | **D1 FTS migration/backups**, Docker/Worker/browser/HIVE, 100 clients, rollback |
| v19.1.1 | Fast Home and independent player | **Next** | First useful browser performance change; playback before global catalogue ready |
| v19.2.0 | Progressive browsing | Not started | Page-based artist/album/playlist loading, virtual scroll |
| v19.2.1 | HIVE peer index and federated search | Not started | Origin isolation, stale/offline peer, duplicates, delist |
| v19.3.0 | Revision-bound browser cache and deltas | Not started | Cache/logout/policy correctness |
| v19.3.1 | Artwork and bridge tuning | Not started | Actual LAN/AWS/Tailscale P95, soak |

## Must complete before enabling new code on a live server

- [x] Source implementation and focused API tests for v19.1.0.
- [x] Local 100k SQLite FTS5 fixture and search query plan.
- [x] Full test regression names compared to baseline: 572 passes; 34 existing failures; zero new failures.
- [ ] Clear or triage inherited 34 failures before a broad production rollout.
- [ ] Confirm exact deployed Git SHA and production settings; stage backup of Docker, Cloudflare D1 and storage.
- [ ] Test real D1 migration, FTS5 export/restore and read/write quota on staging.
- [ ] Run Docker/Worker and desktop/mobile browser playback smoke tests against isolated backend.
- [ ] Test scanning restarts, RAM/disk health, 1–100-user load and HIVE peer outages.
- [ ] Rehearse emergency switch-off, code rollback and appropriate DB recovery.
- [ ] Verify `nullsec.site` compared to direct LAN and record live post-deploy evidence.

## Performance goals (not yet achieved)
- Home usable at P95 <=5s on a qualified link (planned v19.1.1).
- Server-side search API P95 <=1s in real D1/bridge tests (unverified).
- Player usable without full `/api/tracks` download (planned v19.1.1).
- No unplanned rescans, lost playlists, delist leaks or playback interruption.
