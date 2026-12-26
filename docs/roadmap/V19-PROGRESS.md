# WASP v19 — Living roadmap and release gates

**Updated:** 2026-12-26. **Current release:** v19.0.2 SOURCE-TESTED CANDIDATE; not deployed or production-approved.  
**Goal:** Navidrome-style responsive browsing while retaining WASP scanner, HIVE, privacy and playback stability.

| Version | Goal | Verified status | Remaining gate |
|---|---|---|---|
| v19.0.0 | Timing and safety switches | Source-complete candidate; deployment unverified | Docker, browser, rollback, real baseline |
| v19.0.1 | Additive pagination APIs | Source-complete candidate; deployment unverified | Real D1 cost; staging parity and rollback |
| **v19.0.2** | Indexing and shadow checks | **Source complete**; local 20k/100k SQLite parity + index plans tested; 563 passing, 34 baseline fails | **Real D1 index build/cost**, staging browser/Docker/Worker, rollback, critical baseline-failure triage |
| v19.1.0 | Indexed server-side search | Not started | Unicode search, privacy and HIVE parity, load |
| v19.1.1 | Fast Home and independent player | Not started | First meaningful startup improvement; functional playback without global catalogue |
| v19.2.0 | Progressive browsing | Not started | Track/album/artist/playlist paging and virtual scroll |
| v19.2.1 | HIVE peer index | Not started | Origin isolation, stale/offline peer and duplicates |
| v19.3.0 | Revision-bound browser caching and deltas | Not started | Cache/permission correctness on update/logout |
| v19.3.1 | Artwork and bridge optimization | Not started | Verified LAN vs AWS/Tailscale P95, 100-client soak |

## Required gates for every release
- [x] Maintain release checklist, honest test evidence and current roadmap in ZIP.
- [x] Keep the old stable API and audio source behavior available through migration.
- [ ] Complete real D1 query quota tests for index migration (v19.0.2).
- [ ] Verify staged Docker/Worker/server, browser/media and HIVE flows.
- [ ] Triage the 34 inherited failures and never overlook a critical regression.
- [ ] Rehearse rollbacks (code rollback is not DB rollback).
- [ ] Record and compare actual performance of `nullsec.site` to direct LAN.
- [ ] Keep monitoring and kill switch ready on every production release.

## Target outcomes (not yet achieved)
- First useful Home P95 <= 5 seconds (after v19.1.1), returning Home P95 <= 3 seconds (after v19.3.0), search P95 <= 1 second (after v19.1.0) on qualified links.
- No full catalogue prerequisite for Home or player after migration.
- No unplanned full music scans; no delist/privacy leaks; no lost audio/playlist data.
