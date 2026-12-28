# WASP v19.2.0 — Progressive Browsing, Stage 1: Playlists

**Base:** v19.1.1b full source archive. **Status:** source-tested RELEASE CANDIDATE; **not deployed**, not production-approved. The production v19.1.1b environment remains unchanged.

## Added
- Optional **progressive local server playlist browsing** for direct `/#playlists` and `/#playlist/<server-id>` links, as well as navigation from Fast Home. The first playlist page holds up to **50 summary cards**, with a bounded "Load more" control. No upfront local + HIVE full-catalogue download is required for the supported route.
- New read-only `GET /api/v19/playlist-tracks?id=<server-id>&limit=50&cursor=...` returns a server playlist identity, counts, and a bounded first page of locally resolvable tracks in stored playlist order; later pages use a policy/revision-scoped cursor.
- Uses existing track IDs, artwork, delist policy, audio element, and playlist-row handlers. No media is moved or duplicated.
- Existing public playlist play button still invokes the **complete legacy queue**; it never silently plays only the first 50 songs. An explicit full-library button is available in progressive playlist views.
- If a server playlist contains missing/peer references, or if a visitor opens peer/user playlist sections, the browser safely falls back to the established complete local+HIVE loader. This may remain slow and is deliberately tracked for the next phase.
- Added `WASP_V19_PROGRESSIVE_BROWSE=0` configuration toggle in Compose and Docker Worker startup. Requires existing Fast Home, Query API and Indexed Search flags and ready indexes, plus explicit opt-in. `?wasp_fast=0` and `WASP_V19_FORCE_LEGACY=1` still provide legacy fallback.
- Version/label and frontend cache references synchronized to v19.2.0; updated admin release docs, roadmap and deployment checklist.

## Not yet implemented
This is **v19.2.0 Stage 1**, not completion of the entire Progressive Browsing milestone. Artist/album/detail paging, broader recent/most-listened track browsing, user-owned/public/private playlist progressive playback, and HIVE-first progressive browsing remain on the **v19.2.x roadmap**. These are not hidden behind the new flag, and no claims of their availability are made.

## Safety and compatibility
- No database migration, no new table/index, no scanner behavior changes, no music mounts or playback-stream handler changes.
- Existing `/api/tracks`, `/api/playlists`, account/private playlist routes, HIVE and Mobile endpoints remain unchanged.
- Only server-public playlist metadata is sent through the new endpoint. It never queries user-private playlist tables. Hidden tracks are omitted from the paged response; visibly delisted tracks remain marked.
- New APIs are read-only and paginated. No full client catalogue download except the explicitly preserved legacy fallback.
- Do **not** use this archive to overwrite a different GitHub HEAD without comparing the actual changes. Test against a clone and retain the production image and D1 snapshots.

## Tests
- New v19.2.0 focused suite: **7/7 passed** (flag gating, bounded result and cursor behavior, hidden delists, safe mixed-origin fallback, server-only playlist metadata, browser route guards).
- Full native Node regression gate: **637 tests: 603 passed, 34 known inherited failures, 0 new failure names**, after updating version/route assertions to the intentional v19.2.0 design. No claim that inherited failures are resolved.
- Syntax and source checks passed. **Real-browser playback, Portainer deployment, D1 resource quotas and bridge timing remain unverified for v19.2.0.**

## Activation / rollback
Keep `WASP_V19_PROGRESSIVE_BROWSE=0` when first building/updating, and preserve current v19.1.1b Fast Home/Query/Search values. After isolated and real-browser testing, enable the progressive flag *alone* in a maintenance window; preserve all Docker mounts and volumes. To stop only progressive pages, set the flag back to `0` and redeploy. Do not restore a stale database for a frontend flag rollback.

## Known limitations
- Search within local server playlists currently filters *loaded* pages only. Load additional pages to see more matching names; global indexed playlist-name search is not implemented yet.
- A playlist containing peer/missing tracks uses the existing full-catalogue loader. Whole-playlist playback also intentionally uses the legacy complete queue.
- Fast Home is local-catalogue first; HIVE search/index and progressive albums/artists remain separately scheduled.
- No audited benchmarks through nullsec.site, prolonged soak or live delist search checks were conducted for this candidate.
