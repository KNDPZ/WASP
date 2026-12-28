# WASP v19.2.0b — Mandatory Release Checklist

## Implemented in source
- [x] Independent default-OFF Stage 3 environment/Worker/browser switch.
- [x] Bounded and policy-aware artist/album local detail endpoints; scoped cursors and stable sorting.
- [x] Recently Added song paging reuses `GET /api/v19/tracks`.
- [x] Existing Stage 1 Playlists and Stage 2 Artists/Albums grids retained, along with legacy HIVE/full detail fallback.
- [x] No schema migrations, deletion, scanner schedule, music path or other user data changes.
- [x] Build/version strings synchronized in website, admin, Worker and bridge metadata.
- [x] Local focused and full Node test runs completed; see validation report.

## Pending, DO NOT label live approved
- [ ] Verify exact deployed v19.2.0a Git SHA and current rollback image/digest.
- [ ] Capture **fresh** production backup, preserving all post-Dec-28 playlist/accounts/delist activity and confidential Portainer config.
- [ ] Deploy candidate with Stage 3 OFF, smoke-test Home, Stage 1 playlists, Stage 2 grids, playback, login/private/public playlists, HIVE and delists.
- [ ] Test enabled Stage 3 on real 150k+ catalogue and `nullsec.site`/AWS bridge; test 25/50-row cursors across changes and actual SQLite query plan/read costs.
- [ ] Check artist bio/gallery/discography and album multi-artist soundtrack after **full view** fallback.
- [ ] Check saved queues, play/seek/skip during route switches, long-queue legacy fallback, guest auth, mobile browser, profile and no new rescans.
- [ ] Verify CPU/RAM/WAL/boot-drive usage and representative 30-minute canary; no new 1–100-user capacity claim.
- [ ] Rehearse OFF switch and previous-image rollback with *current* user data; no stale DB restore.
- [ ] Review inherited 34 suite failures; avoid declaring all regressions cleared.

**Production status:** v19.2.0a was user-confirmed running, Stage 3 v19.2.0b is a source candidate pending live validation.
