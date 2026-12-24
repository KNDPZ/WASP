# WASP v19.0.1 — Validation report

**Result:** Source-tested release candidate; **not approved for direct production deployment**.
**Source baseline:** v19.0.0 full-source ZIP supplied in the prior WASP work.
**Date:** 2026-12-25.

## Checks completed

| Check | Result |
| --- | --- |
| New v19 API/Worker, cursor, security, privacy and scale tests | 13/13 passed |
| Startup/profile + v19 focused regression tests | 44/44 passed |
| Full Node regression suite | 557 passed, 34 known failures, zero new failing test names |
| Native SQLite 100,000-track fixture | Track pages limited to 100 rows; test completed |
| Real Worker routing with isolated SQLite-backed D1 adapter | Default deny, opt-in enable, reset, read-only requests verified |
| Legacy `/api/tracks`/`/api/playlists` code diff | Original handlers untouched; new route is separate |
| Syntax for JS, Docker shell and version sync | Passed source checks |
| Repo ZIP integrity, exact-base application and manifest | Packaging validation to be completed when ZIP is generated |

## Explicit limitations

- **No actual Cloudflare D1 database query budget measured.** The grouped artist/album SQL groups data across tracks and is not indexed for high-volume production use until v19.0.2.
- No live `nullsec.site` or LAN performance measurements, AWS bridge test, real Docker runtime, memory pressure/scan stability soak or real browser playback session was executed here.
- The v19.0.1 API is disabled by default, the actual browser still uses the previous full-catalogue loading path and no faster startup is claimed.
- The 34 previously recorded regression failures remain unresolved. A source differential pass does not authorize release to production without classifying critical failures and completing predeployment checks.
- Policy verification for very large hidden artist/album groups deliberately fails closed until indexes and complete parity can be established.
- SQLite fixture tests do **not** substitute for Cloudflare D1 and realistic quota testing.

## Live deployment gates still outstanding

- Confirm Git SHA and exact v19.0.0 source baseline in the GitHub repository and currently running Docker image.
- Isolated Docker/Worker deployment with synthetic 50k/100k fixtures; measure D1 rows read and query latency for each endpoint.
- Test delists, guest/private users, HIVE peers, playlists, actual audio and scanner under restart/network failure.
- Rehearse rollback to the prior known-good Docker image with the existing volumes and mounted music unchanged.
- Obtain operator go/no-go for any live rollout; do not enable experimental APIs on the live server before those checks.

## Emergency fallback

Keep `WASP_V19_FORCE_LEGACY=1` (default) and `WASP_V19_QUERY_APIS=0` (default). If the image itself regresses, restore the saved v19.0.0 image and configuration, keeping all D1/volume/music data. No v19.0.1 schema change needs reversing.
