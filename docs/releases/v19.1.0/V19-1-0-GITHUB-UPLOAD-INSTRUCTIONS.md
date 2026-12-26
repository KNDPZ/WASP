# WASP v19.1.0 — GitHub Upload and Staging Instructions

1. Confirm the source repository is exactly **v19.0.2** (the changes-only ZIP is based on this version). Preserve your current deployed Git SHA and Docker image.
2. Extract `WASP-v19.1.0-GITHUB-UPDATE-ROOT-READY.zip` into a checked-out clone, preserving its paths. Never upload the ZIP as one file; commit the extracted files.
3. Run `node scripts/sync-version.mjs`, `node scripts/build-docs.mjs`, `node --test tests/v19_1_0_search.test.mjs` and `node scripts/check-v19-regressions.mjs`; review GitHub Actions results after push.
4. Deploy to **isolated staging first**. Keep `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_GROUP_APIS=0`, `WASP_V19_SEARCH_APIS=0` in production.
5. Only in isolated staging, after a verified backup, run `migrations/v19_1_0_fts_search.sql` against the copied D1/SQLite instance. It creates FTS5 virtual tables and triggers and backfills the tracks index. This is optional and not executed by any app startup path.
6. After the migration, on staging only, enable `WASP_V19_FORCE_LEGACY=0`, `WASP_V19_QUERY_APIS=1`, and `WASP_V19_SEARCH_APIS=1`. Try `/api/v19/search?q=linkin&limit=25` and test no-index failure, policy changes, uploads/deletes and pagination.
7. Check all release gates in `docs/releases/v19.1.0/RELEASE-CHECKLIST.md` before considering a live update. Record real D1 quotas, concurrency, playback, scanner storage, and rollback evidence.

**Emergency:** Turn the new search API OFF with `WASP_V19_SEARCH_APIS=0` or the global legacy switch. If reverting the source, deploy the saved v19.0.2 image. This does **not** remove optional database triggers/indexes; plan schema rollback separately. Never run `docker compose down -v` or delete persisted music state.

**Current status:** Source-only checks passed; live deployment, D1 cost and rollback unverified. No GitHub push or deployment performed by this package.
