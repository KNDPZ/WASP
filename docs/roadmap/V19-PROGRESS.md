# WASP v19 — Living Upgrade Roadmap

**Updated:** 2026-12-27. **Current candidate:** v19.1.1, SOURCE-TESTED, NOT PRODUCTION-APPROVED.

| Version | Goal | Verified development status | Remaining release gates |
|---|---|---|---|
| v19.0.0 | Startup timing and safety switches | Source complete; live unverified | Real timing, Docker/browser/rollback |
| v19.0.1 | Bounded paginated APIs | Source complete; live unverified | D1 costs and staging parity |
| v19.0.2 | Catalogue indexing, shadow comparison | Source complete; 100k SQLite fixture | Real D1 index migration, backups and quotas |
| v19.1.0 | Indexed local search | Source complete; 100k FTS fixture | FTS5 backfill/restore and production-like performance |
| **v19.1.1** | **Fast Home and player decoupling** | **Source complete; Fast Home opt-in/OFF by default; 100k indexed resolve fixture** | **Real browser playback, D1 staging, Docker, AWS bridge, 100-client load and rollback** |
| v19.2.0 | Progressive artist/album/track/playlist browsing | Not started | Eliminate full-library fallback for all common views |
| v19.2.1 | Fast HIVE federation/search | Not started | Peer indexing, outage and policy tests |
| v19.3.0 | Browser cache + incremental catalogue sync | Not started | Revision, privacy, logout and delist correctness |
| v19.3.1 | Art scheduling, bridge tuning, final optimization | Not started | LAN vs nullsec.site P95, CPU/RAM/storage soak |

## Mandatory release rules (every future update)

- [x] Release artifacts include the complete GitHub notes, release-specific checklist and living roadmap.
- [x] Development keeps legacy endpoints and playback compatibility while new features are staged.
- [ ] Triage the 34 inherited test failures before approving critical rollout.
- [ ] Validate v19.0.2 and v19.1.0 SQL migrations against a backed-up staging D1 database.
- [ ] Verify real Docker/Portainer startup and scan-cache stability after restart.
- [ ] Verify indexed Fast Home and search in real mobile/desktop browsers without initial `/api/tracks`.
- [ ] Verify guest/account/profile, playlists, remote HIVE and delist correctness while music plays.
- [ ] Test 1/10/25/50/100 concurrent clients, RAM, D1 quotas and 24-hour scanner soak.
- [ ] Rehearse server feature-disable and previous-image rollback; preserve all user/data writes.
- [ ] Measure baseline and post-deploy performance on direct LAN and nullsec.site AWS/Tailscale route.

## Performance targets, not claimed achieved

- P95 usable Home <=5 seconds on a qualified connection.
- P95 local indexed search <=1 second on measured production-like D1 and bridge path.
- First playable local song must not require the full `/api/tracks` response when Fast Home is enabled.
- No unexpected music rescan, playback interruption, delist leak, lost playlist or privacy regression.

**Next source milestone:** v19.2.0 — Progressive Browsing. **Current staging blocker:** Validate v19.1.1 in an isolated production-like Worker/Docker environment first.
