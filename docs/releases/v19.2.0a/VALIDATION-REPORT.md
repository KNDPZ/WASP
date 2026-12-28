# WASP v19.2.0a Stage 2 — Validation report

**Build:** 2026-12-28 (Asia/Manila). **Source baseline:** exact v19.2.0 Stage 1 ZIP. **Status:** Source tested; no automatic live upgrade.

- New Stage 2 tests (5): default-off fail-closed gating, index readiness, group capability independent of GROUP_APIS, 25-row keyset pages, stale revisions and hidden artist/album security, browser fallback contracts.
- Full Node suite before final packaging: 642 tests, **608 passed / 34 inherited failures / zero new failure names** against the Stage 1 full-source baseline (637 tests, 603 passed / 34 inherited failures).
- JavaScript syntax checked: `public/app.js`, `src/v19-catalogue.js`, supporting runtime files. Version synchronizer ran against source tree.
- No real remote production API, browser automation on actual WASP, live D1 read budget, Cloudflare, AWS bridge or HIVE outage test was performed here.
- Unverified: multi-artist merge parity, album compilation grouping, artist/album detail without full catalogue, any page-visited playback/resource soak, 1/10/25/50/100 client loads.
- Stage 1: user reported all eight live browser checks PASS on v19.2.0 and noticed transient playlist-detail blank/loading state; that observation is treated as user-reported production evidence for Stage 1 only, **not v19.2.0a**.

**Rollout safety:** Separate `WASP_V19_PROGRESSIVE_GROUPS=0` default ensures updating the image alone does not expose new artist/album progressive pages to current Stage 1 users.
