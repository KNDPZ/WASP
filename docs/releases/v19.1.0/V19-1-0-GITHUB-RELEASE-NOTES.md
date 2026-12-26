# WASP v19.1.0 — Indexed Server-Side Search

**Base:** v19.0.2. **Release type:** Experimental performance architecture. **Status:** Source-tested candidate; NOT production-approved.

## What's new

- Added the optional `GET /api/v19/search` local-library search endpoint using SQLite FTS5 inverted indexing, matching track titles, artist names and album names with ranked results.
- Added explicit `WASP_V19_SEARCH_APIS=0` flag, in addition to existing global legacy and API switches. All remain safely disabled by default.
- Added the optional `migrations/v19_1_0_fts_search.sql` file for an operator-controlled FTS index, backfill and triggers; nothing runs automatically on startup, scans or ordinary deployment.
- Search fails closed when the index is missing or migration readiness is unverified. Invalid queries and cursors return controlled errors; index search results respect server delists.
- Bounded search pages (up to 50), up to 500 candidates per cursor sequence, and cursor invalidation if the search query, catalogue revision or delist policy changes.
- New focused tests, a 100,000-track SQLite performance fixture and expanded GitHub Actions validation. Updated version metadata, release checklist and living v19 roadmap.

## Existing functionality preserved

The browser keeps its existing full-catalogue startup and JavaScript search. `/api/tracks`, HIVE peer federation, music scanner/cache, audio playback, accounts, playlists, profiles, WASP Mobile and PollenForager are unchanged. No music rescan, database migration or automatic background indexing is introduced by deploying this code alone.

## Test evidence

- 52/52 focused tests passed.
- 606 full-suite tests: 572 passed, 34 previously recorded failures, **zero new failures**.
- Offline 100,000-track SQLite fixture: 1,000 hits for test query; FTS5 virtual index and primary-key lookup confirmed; measured P95 ~12.6 ms in this local environment, **not D1 or live server**.
- Worker route gating, malformed input, delist hiding, rank ordering, search cursor reset and index changes verified in local test fixtures.
- No Docker runtime, real Cloudflare D1 benchmark, production browser test, AWS/Tailscale load test, live scanner soak or rollback rehearsal has been performed.

## Upgrade and safety

1. Verify the deployed Git tree matches v19.0.2. Back up source, previous image, Portainer env and persistent data.
2. Apply the changes-only ZIP preserving relative paths, commit/push, run CI, and test in staging.
3. **Keep all experimental flags disabled on live (`FORCE_LEGACY=1`, `QUERY_APIS=0`, `SEARCH_APIS=0`, `GROUP_APIS=0`).**
4. Test the standalone FTS5 SQL migration only against an isolated backed-up database; D1 virtual-table backups have specific export requirements.
5. Do not activate the new route on production before D1 quota, response latency, scanner/write overhead and rollback checks pass.

## Known limitations

This release does not accelerate initial browser rendering: the browser still uses legacy search. New API searches **local** tracks only; federation search follows in v19.2.1. FTS5 token-prefix matching is not fuzzy/substring search, and short single-letter searches are not supported. The 34 pre-existing test failures remain unresolved.

## Next milestone

**v19.1.1 — Fast Home & Independent Player Startup.** This will be the first planned browser-path migration, behind a kill switch with fallback to legacy loading.
