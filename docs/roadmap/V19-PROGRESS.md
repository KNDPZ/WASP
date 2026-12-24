# WASP v19 — Living roadmap and release gates

**Updated:** 2026-12-25.  
**Current development:** v19.0.1 source-tested candidate; **live deployment NOT confirmed**.  
**Current user goal:** Spotify/Navidrome-style fast loading without losing HIVE, playback, profiles, scanner stability or free-listening capabilities.

| Release | Scope | Verified status | Remaining production gate |
| --- | --- | --- | --- |
| **v19.0.0** | Timing, measurements, kill switch | Source candidate completed; no confirmed production deployment | Docker/Worker/browser validation, first benchmarks, rollback rehearsal |
| **v19.0.1** | Bounded paginated APIs and lightweight bootstrap | **Source-tested candidate**; 557 passed, same 34 known failures; 100k in-memory SQLite tested | Actual D1 costs, grouped-query parity/indexes, full staging, rollback and operator approval |
| **v19.0.2** | Indexed catalogue + shadow legacy comparisons | Not started | D1 read/write budget, artist/album group parity, no scanner rebuild |
| **v19.1.0** | Fast server-side search | Not started | Search matches, Unicode, delists, privacy, guest/peer load |
| **v19.1.1** | Fast Home and independently ready audio player | Not started | No full-catalogue prerequisite; real playback/queue/login + fallback |
| **v19.2.0** | Progressive track/album/artist/playlist browsing | Not started | Large catalogue page/scroll/playlist integrity and memory |
| **v19.2.1** | Fast HIVE peer index | Not started | Offline/reconnecting peers, identity scope, duplicates, source health |
| **v19.3.0** | Revision-safe browser caching and delta updates | Not started | Corrupt/quota cache, removed tracks, logout, delists, security |
| **v19.3.1** | Artwork/bridge performance and final stabilization | Not started | Actual LAN vs nullsec.site P95/TTFB and 100-client soak |

## Global checklist (open items)
- [x] Agree staged v19 roadmap and non-destructive migration rules.
- [x] Build v19.0.0 safety foundation source candidate.
- [x] Build v19.0.1 additive shadow APIs source candidate.
- [x] Include version-specific checklists and living roadmap in release artifacts.
- [ ] Verify v19.0.0 through production-like tests; record deployment status rather than assume it.
- [ ] Verify v19.0.1 with actual D1 read quotas, album/artist query cost and full peer/guest cases.
- [ ] Resolve/triage 34 pre-existing regression failures; none critical can be ignored.
- [ ] Execute v19.0.1 staging test and rollback rehearsal.
- [ ] Develop/validate v19.0.2 indexed D1 summaries and shadow result comparison.
- [ ] Develop, test and release v19.1.0 through v19.3.1 sequentially with separate checklists.
- [ ] Validate real `nullsec.site` first-visit and returning-visit performance on LAN and AWS bridge.
- [ ] Retire legacy catalogue startup only after compatibility is proved for peers and older Android builds (not promised by v19 itself).

## Project-level performance targets (not yet achieved)
- First usable Home P95 <= 5 seconds on healthy connection after v19.1.1.
- Cached returning Home P95 <= 3 seconds after v19.3.0.
- Indexed search P95 <= 1 second once enabled after v19.1.0.
- No full catalogue download to make Home/player functional; no update-triggered full scan.

## Every release must include
1. `docs/releases/<version>/RELEASE-CHECKLIST.md` with actual evidence, unverified conditions, pre/post-deploy checks and rollback steps.
2. This living roadmap file accurately showing source-complete, staged, deployed and remaining work.
3. A changes-only ZIP **tied to the exact prior version**, a complete source ZIP, hashes/manifest and GitHub release title/notes.
4. No false claim of production readiness from local SQLite tests or the existing 34 failures.
5. Proof that artist/playlist/profile/privacy, old WASP clients, music scanning and Docker mounts remain safe.
