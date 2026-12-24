# WASP v19.0.1 — Additive Paginated Catalogue APIs (Shadow Mode)

**Base:** WASP v19.0.0 source candidate, no mobile/server restart migration.

## Added
- Opt-in read-only API namespace for a lightweight first-page bootstrap, bounded track and server-playlist pages, and shadow-only artist/album summaries.
- Stable local song IDs and keyset cursors; revision and delist-policy fingerprints invalidate stale cursors (`409` reset required).
- Bound track pages to 100 records, server playlists to 50, artists/albums to 25, and initial bootstrap to 12 tracks plus up to 8 playlist summaries.
- Apply server delist visibility before returning tracks, never expose hidden track titles in page results; mark visible delisted recordings explicitly.
- Read-only `capabilities` endpoint accurately reports search as unimplemented.
- Feature gate: **both** `WASP_V19_FORCE_LEGACY=0` and `WASP_V19_QUERY_APIS=1` are required; default `1` and `0` respectively keep the new API unavailable.
- Updated release checklist, roadmap, and CI source tests, including a 100,000-track SQLite fixture.

## Preserved
- `/api/tracks`, `/api/playlists`, `/api/catalog-version`, all HIVE peer routes and WASP Mobile clients.
- Existing browser loading path, audio queue, search interface, playlists, profile privacy, scanner and folder-index cache.
- Existing DB schema, Docker mounts, music files, accounts and current artwork behavior.
- Existing diagnostic collector and legacy startup toggle; new query APIs are never called by the live web UI.

## Important limitations
- Grouped artist and album queries are **not** D1-index optimized yet. They are shadow/test only, and policy verification intentionally fails closed if it cannot prove a group contains public tracks within a bounded check.
- New track pages currently return core metadata rather than the complete legacy `/api/tracks` enriched genres, reactions and release-year projection. They are **not** interchangeable with the legacy response; detailed parity belongs to v19.0.2.
- No playback speed improvement is expected from v19.0.1 itself. Fast Home/player integration happens in subsequent releases.
- Existing 34 test failures remain; production Docker/D1/EC2/rollback integration is not verified here. This release is **not yet production-approved**.

## Validation
- Native Node source regression gate: 557 passed, 34 known failures; **zero new test failures** relative to the reviewed v19.0.0/v18.10.5c failure list.
- Release-specific tests: real Worker route/flag integration against a mock-D1 SQLite backend, keyset order/ties, malformed cursors, policy changes, hidden tracks, server-only playlists, bounded bootstrap and 100k SQLite sample.
- Focused release/stability checks and packaging verification are recorded in `VALIDATION-REPORT.md`.

## Deployment and rollback
Read `V19-0-1-GITHUB-UPLOAD-INSTRUCTIONS.md` and `RELEASE-CHECKLIST.md`. This is an **exact-v19.0.0-base** changes-only patch; do not overwrite a later GitHub branch blindly. Test first in an isolated Docker/Worker replica. Keep query flags off in production; if troubleshooting, set `WASP_V19_FORCE_LEGACY=1`, then restore the saved v19.0.0 image if needed. Never run `docker compose down -v` or delete music/index volumes.

**Next planned release:** v19.0.2 — Indexing and shadow contract parity. The complete remaining roadmap is in `docs/roadmap/V19-PROGRESS.md`.
