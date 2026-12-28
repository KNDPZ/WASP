# WASP v19.2.0 — Release / Rollback Checklist

## Implemented and source-tested
- [x] Local server playlist summaries load in bounded pages of 50 with cursor semantics.
- [x] Playlist track details page using new bounded read-only endpoint, no complete catalogue required for local-only playlist.
- [x] Missing and peer references use legacy loader rather than truncating queues.
- [x] Delist-hidden tracks absent from paginated detail, delisted metadata marked.
- [x] Private/user/peer playlist routes unchanged; full playback queue fallback retained.
- [x] New flag off by default, global legacy kill switch retained, cached frontend imports refreshed.
- [x] Source checks and 7/7 focused tests pass.
- [x] Full regression: 637 total, 603 pass, 34 inherited failures; zero additional unexplained failure names.

## MUST do before first production activation
- [ ] Compare exact v19.1.1b source baseline with actual deployed Git commit and preserve any local changes.
- [ ] Verify existing production backup/rollback image remains valid, take new consistent backup immediately before upgrade, and preserve Portainer stack/env configuration.
- [ ] Run isolated Miniflare Worker test using real **current** database copy and mixed local/peer playlists.
- [ ] Browser smoke test initial Home and direct /#playlists /#playlist, navigation and queue/audio under Chrome and mobile.
- [ ] Guest and logged-in privacy tests, hidden artist/song delist tests with real rules including search and browse.
- [ ] Performance and D1/SQLite read budgets, no unnecessary rescans or memory/disk creep, nullsec.site vs LAN latency, long playlist paging.
- [ ] Check 34 pre-existing failures; classify any that are safety/security/data integrity critical.
- [ ] Verify current Docker image SHA and exact release metadata; never rely only on a mutable staging tag.

## Activation sequence (supervised, not automatic)
- [ ] Build to an isolated container first with `WASP_V19_PROGRESSIVE_BROWSE=0`.
- [ ] Confirm v19.2.0 version labels and v19 APIs; test normal legacy fallback and audio.
- [ ] Set only `WASP_V19_PROGRESSIVE_BROWSE=1` on the tested instance; keep existing Fast Home and Search settings, `GROUP_APIS=0`.
- [ ] Verify browser Network tab: `/#playlists` requests `/api/v19/playlists?limit=50` and no initial `/api/tracks` for local-only preview.
- [ ] Verify local playlist page requests `/api/v19/playlist-tracks` with 50 track cap; music plays and long playlist can load more.
- [ ] Verify HIVE and user playlists use full fallback and maintain private access; preserve complete queue when pressing tile play.
- [ ] Confirm full-loader fallback works after disabling the flag or using `?wasp_fast=0`.
- [ ] Collect repeated latency, memory and scanner metrics; operator approval after soak.

## Emergency recovery
Set `WASP_V19_PROGRESSIVE_BROWSE=0` and redeploy stack without changing database. If any v19 canary has a security or playback regression, set `WASP_V19_FORCE_LEGACY=1` and return to previous image using preserved configuration. **Never** use `docker compose down -v` or restore an older database over newer user writes without reconciliation.

**Status: not live verified; do not claim production-approved.**
