# WASP v19.1.0 — Indexed Server-Side Search

**Release state:** Source-tested release candidate. The experimental search API is disabled by default and no frontend consumes it. No measurable live startup acceleration is claimed.

## What changed
- Optional, bounded, read-only local track search at `GET /api/v19/search?q=linkin%20park&limit=25` with title, artist and album matching. Uses an indexed SQLite FTS5 virtual table with BM25 relevance ordering. **No HIVE peer results yet.**
- Results include existing track IDs and playback metadata, but no media bytes or music storage paths. Delisted records are omitted when hidden from search; otherwise they are explicitly marked delisted so clients know not to offer playback.
- Searches require all three opt-ins: `WASP_V19_FORCE_LEGACY=0`, `WASP_V19_QUERY_APIS=1`, and `WASP_V19_SEARCH_APIS=1`. Off by default; returning 404 before querying D1.
- Explicit, separately operator-run migration `migrations/v19_1_0_fts_search.sql` creates FTS index/triggers and backfills existing tracks. It has **no automatic execution** on installation, startup, catalogue request, scan or update. Index missing/incomplete => controlled 503, no table scans.
- Max search page: 50 results; max cursor browsing window: 500 indexed matches. Queries 1–6 words of 2–32 Unicode characters each (raw string <=96), parameterized FTS5 search. Cursor is tied to query, catalogue revision and current delist policy.
- Search index updates with title/artist/album edits and track insertions/deletions via SQLite triggers **only after optional migration**.
- Legacy `/api/tracks`, browser search, mobile, audio player, HIVE, scanner, playlists and account routes are unchanged. Browser is not switched to the new search in v19.1.0.

## Local verification
- 52/52 focused v19/startup/boot tests passed before packaging.
- Full native test regression gate: 606 tests, 572 passed, **34 previously recorded failures**, zero newly failing tests relative to the approved v18.10.5c failure-name baseline.
- Isolated in-memory SQLite 100,000-track fixture: 1,000 matching tracks, FTS index used; 25 sample queries p50 around 3.15 ms and p95 around 12.60 ms in this environment. **Not** an actual Cloudflare D1 or `nullsec.site` benchmark.
- Worker handler tested with all switches on/off, absent schema, installed schema and safe query results. Tested FTS data mutations, malformed queries, cursor reset on policy/catalogue revision, and index query plans.
- ZIP reconstruction and source hashes must be verified during packaging.

## Required staging tests before enabling on live
1. Confirm the exact current Git SHA and v19.0.2 baseline (never apply changes-only ZIP over a different release).
2. Back up Docker data, D1, R2 metadata references, Git commit, all environment settings, and keep the previous image available. New FTS5 virtual tables require special care with D1 export tooling; verify backup restoration before applying the SQL.
3. Clone a representative D1 database into staging; execute the optional FTS SQL **only on staging**; verify row-read/write cost, query latency, import/export, initialization and indexing under real 50k–100k sizes.
4. Verify album/artist localized titles, punctuation, multi-artist metadata, hidden delists, new uploads, edits, deletion and rescans. Test 1/10/25/50/100 parallel users and abusive search inputs.
5. Verify Docker, Cloudflare Worker, browser, login/logout, playlists, HIVE routes, stream byte ranges, playback while navigating, and no unexpected rescan / boot-drive bloat.
6. Rehearse rollback with feature switch reset and old code image. **Code rollback does not remove the optional FTS triggers/index.** Reverting schema requires separate, separately tested SQL and backups.
7. Observe `nullsec.site` and LAN real timings and confirm no regressions in startup or D1 quotas before considering production promotion.

## Suggested staging-only flags
```env
WASP_V19_FORCE_LEGACY=0
WASP_V19_QUERY_APIS=1
WASP_V19_SEARCH_APIS=1
WASP_V19_GROUP_APIS=0
```
For production deploys of this release candidate, keep defaults `1,0,0,0` respectively. To immediately disable the experimental search, set `WASP_V19_SEARCH_APIS=0`, or restore `WASP_V19_FORCE_LEGACY=1`, then restart/redeploy as required for your environment.

## Known limitations
- Search is local-library only in this milestone; federated search belongs to v19.2.1.
- FTS5 prefix-token matching, not arbitrary substring/fuzzy matching. Single-character queries are rejected. Some languages need later tokenizer tests.
- Search requests examine at most 500 ranked matches per cursor sequence; results can be sparse if delists hide matches.
- No browser performance improvement until the new API is integrated in future releases (v19.1.1+).
- Production Cloudflare D1 FTS5 support has been confirmed in public documentation, but its actual costs, behavior on this deployment and recoverability have not yet been measured.
