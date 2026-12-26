# WASP v19.1.1a — Validation report

**Status:** Source-tested release candidate. **No Docker/staging/production activation performed.**

## Tests executed in this environment (Node.js v22.16.0)
- Focused v19, boot screen and guest profile tests: **81/81 passing**.
- Dedicated v19.1.1a readiness tests: **8/8 passing**, including actual Worker handler guest denial and authenticated admin read-only report.
- Full Node regression suite: **628 total, 594 pass, 34 previously recorded failures**. Zero newly failing test names against the established baseline.
- Verified missing-index and partial-index fail-closed behavior, completed-marker structural readiness (which never claims production approval), no secret/SQL error exposure and GET-only probe design.
- Version synchronization performed with `node scripts/sync-version.mjs` and admin docs build with `node scripts/build-docs.mjs`; JavaScript syntax and archive integrity checks included in final packaging.
- Update patch exact-byte reconstruction against the **v19.1.1 full source ZIP** and SHA-256 manifest: **verified** (609 source files, no removals).

## Not tested / NOT PASSED
- Live `nullsec.site` admin session and actual `/api/admin/v19/readiness` response.
- Live D1/SQLite schema presence, FTS5 backfill correctness, provider-specific D1 read quota and actual query latency.
- Actual Docker/Portainer startup, full user playback, browser boot/guest flows, HIVE peers and any 100-user test.
- Real recoverable backup, Time Travel/FTS restore, rollback rehearsal, 24-hour scanner soak or RAM/disk observation.
- 34 inherited failing tests remain open; they are not newly introduced and are **not** classified as harmless.

## Safety / data migration
The new handler performs only bounded `SELECT` queries. The release contains **no executed migration** and leaves `WASP_V19_FORCE_LEGACY=1` and other opt-in flags OFF by default. The operator must independently confirm existing database initialization does not carry unrelated writes on their deployment. Structural index readiness is necessary but is **not sufficient** to approve activation.
