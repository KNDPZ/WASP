# WASP v19.2.0a — Mandatory Release / Rollback Checklist

## Implemented and source-tested
- [x] Progressive Artists / Albums local lists use bounded 25-row keyset pages.
- [x] Preserve previously deployed Stage 1 playlist behavior with a **new default-off** `WASP_V19_PROGRESSIVE_GROUPS` flag.
- [x] Group routes fail closed without search index, catalogue indexes, required flags, or correct FTS5 marker.
- [x] Delist-hidden test artist and album group records are absent from response.
- [x] Invalid/stale cursors reset (HTTP 400/409); no automatic database migration or scanner changes.
- [x] Detail views, HIVE, private/public playlists and whole queues continue existing full-catalogue fallback.
- [x] All current-version labels and cache asset references synchronized.
- [x] New source fixture tests and Node full-suite differential regression check.

## Required pre-live checks (NOT COMPLETE)
- [ ] Confirm actual installed v19.2.0 Git tree/commit is an exact base for the changes-only update.
- [ ] Fresh consistent database and saved Docker image/Portainer config/volumes/mounts; exact rollback image accessible.
- [ ] Isolated Miniflare test against current live-sized database copy, with hidden artist+album and multi-artist identities.
- [ ] Browser direct-load `/#artists` and `/#recent/albums`; first 25 without `/api/tracks`; advancing cursor with no duplicates.
- [ ] Measure actual SQLite/D1 grouped-query latency and rows-read on 150k+ catalogue, CPU/RAM + AWS/Tailscale P50/P95. Stop if high resource cost.
- [ ] Verify no unexpected audio interruption on group navigation and detail fallback, no scan, no client errors.
- [ ] Verify merged artists and albums (especially differing names/cases and soundtracks) before claiming full identity parity.
- [ ] Guest/registered/admin tests including private playlist API endpoints, delists, missing songs, HIVE peers/offline fallback and rollback.
- [ ] Triage all 34 inherited failures, especially security/data-integrity blockers.
- [ ] Collect browser and load/soak evidence; user/administrator approves staged activation.

## Supervised canary / rollback
- [ ] First deploy image with `WASP_V19_PROGRESSIVE_GROUPS=0` and verify Stage 1 regressions absent.
- [ ] Set only new flag to `1`, keep `GROUP_APIS=0`, check both capabilities true and browse lists; confirm details preserve legacy.
- [ ] If any failure set `WASP_V19_PROGRESSIVE_GROUPS=0` and redeploy. `?wasp_fast=0` is an immediate per-browser fallback; `WASP_V19_FORCE_LEGACY=1` is server-wide emergency fallback.
- [ ] Never use `docker compose down -v`; don't overwrite the current live DB with a stale offline backup without reconciling new user data.

**Production approval: PENDING.** Passing source fixtures is not evidence of live browser or deployment correctness.
