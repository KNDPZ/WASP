# WASP v19.2.0b — Progressive Details & Recently Added Songs (Stage 3)

**Base:** exact WASP v19.2.0a Stage 2 source. **Type:** optional browser performance increment; **deployment:** not performed; source candidate, not production-approved.

## Changes

- Added **opt-in** local `GET /api/v19/artist-tracks?artist=...&limit=25` with bounded cursor paging (most recently added first) and `GET /api/v19/album-tracks?artist=...&album=...&limit=50` ordered by local track number, then stable ID. Both read exclusively from the existing indexed local SQLite/D1 catalogue; no new DDL, migrations, scans or synchronization.
- Added progressive **local-only artist and album detail previews** for `/#artist/<name>` and `/#album/<artist>/<album>`, and 25-at-a-time Recently Added local song browsing at `/#recent` and `/#recent/songs`. UI labels distinguish *loaded pages* from the complete HIVE catalogue. A button always provides the existing rich full-library view.
- Added `WASP_V19_PROGRESSIVE_DETAILS=0` (default **OFF**) as a third independent activation gate after previously enabled Stage 1 Playlists and Stage 2 Artists/Albums. An image update by itself cannot activate Stage 3; prerequisite Query APIs, Fast Home, Search, Progressive Browse and Progressive Groups must be enabled too.
- Security: artist/album identifier length and parameter allowlists; cursors bound to query identity, catalogue revision and delist-policy fingerprint; hidden tracks filtered on the server. Responses contain only projected public local track data and `cache-control: private, no-store`.
- The previously approved `/#home`, Playlists, `/#artists`, `/#recent/albums`, audio element, queue persistence, scanner, HIVE, user/public/private playlists and server administrator behavior retain their existing paths.

## Explicit limitations

The Stage 3 **detail preview is not a replacement for the complete artist/album pages**: local aliases/merged artist identities, PollenForager biography/gallery/tags, popular-HIVE charts, soundtrack multi-performer aggregation, album reactions and all-HIVE queues remain in the existing full-library view. A currently loaded song list is *not* a complete album or a complete playback queue. Opening older artist discography routes uses legacy; full view never truncates HIVE or saved queues.

Stage 3 changes only local previews, not peer/federated search; the latter remains v19.2.1. Recent-song paging uses the existing `/api/v19/tracks` API and does not yet replace every chart or ranking screen. Heavy/unbounded queries, global sort parity, memory stress and runtime Docker browser performance require production validation; no faster network benchmark is claimed.

## Tests

- Eight focused Stage 3 tests passed for gating, FTS/index fail-closed behavior, parameter validation, 25/50-row paged results and stable ordering, delist policy, cursor revisions/identity binding, and browser fallback.
- Full Node suite compared against unmodified v19.2.0a baseline. See `VALIDATION-REPORT.md` for exact counts and inherited failures.
- JavaScript syntax, Docker shell syntax, metadata/version labels and archive CRC/hash verification: see validation report.
- No real-browser, production ZimaOS, AWS/Tailscale bridge, scanner soak, live private API, HIVE parity or load test performed for Stage 3.

## Controlled rollout

1. Back up the **current** production SQLite/D1 (including WAL-consistent data), Portainer stack and previous Docker image. Do not restore the older December 28 snapshot over newer user activity.
2. Rebuild and deploy v19.2.0b on the exact v19.2.0a source/branch with `WASP_V19_PROGRESSIVE_DETAILS=0`. Verify `GET /api/v19/status` reports `release: 19.2.0b` and Stage 1/2 continue working.
3. In a supervised quiet window, add/set `WASP_V19_PROGRESSIVE_DETAILS=1` in Portainer and redeploy without updating unrelated images or mounts. Keep `GROUP_APIS=0`; it is not needed.
4. Check capabilities for `resources.progressiveDetails=true`, API calls for 25/50-row pages with no duplicates, browser `/#recent`, `/#artist/...` and `/#album/...`; ensure audio stays uninterrupted. Validate delisted tracks, private playlists and complete rich-detail fallback. Compare localhost to `nullsec.site:8080` startup/request latency and resource costs.
5. **Rollback:** `WASP_V19_PROGRESSIVE_DETAILS=0`, redeploy; if needed use preserved previous image with unchanged volumes. Never use `docker compose down -v`. Disabling this flag needs no DB restore.

**Release title:** `WASP v19.2.0b — Progressive Details & Recent Songs (Stage 3)`
