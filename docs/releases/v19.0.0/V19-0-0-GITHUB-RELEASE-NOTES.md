# WASP v19.0.0 — Performance Baseline & Safety Switches

**Release type:** Foundation / observability, no fast-loading path enabled yet.  
**Exact source baseline:** v18.10.5c full source (not an arbitrary live GitHub HEAD).  
**Release status:** Candidate until the isolated deployment, LAN/bridge benchmarks and recovery rehearsal have passed.

## Added

- Opt-in, local-only startup performance report. Open WASP with `?wasp_perf=1` in the page URL, load normally, and inspect `window.__waspV19Perf.report()` in Developer Tools. The existing **Copy diagnostic report** button also includes timings while the loader is visible.
- Records only fixed stage names and numeric values: request-to-headers, decoded stream completion, JSON parse tail, total response time, first ready render, backend timing hint and edge-cache HIT/MISS if supplied. **Does not upload, persist or print full URLs, query parameters, credentials, response bodies or user information.**
- Optional `Server-Timing: wasp_backend;dur=...` for five startup GET APIs: `/api/catalog-version`, `/api/tracks`, `/api/playlists`, `/api/site`, `/api/entity-reactions`. No body cloning or D1 writes; disabled by default.
- Public, no-store `/api/v19/status` returns safe boolean configuration and confirms legacy-only readiness without requiring D1 or R2.
- Future feature-switch foundation: `WASP_V19_FORCE_LEGACY=1` is the default; future fast APIs are advertised as **unavailable and disabled**. There is no experimental player or catalogue path in this release.
- GitHub Actions v19 validation workflow with critical test gate and a recorded list of 34 pre-existing failures so that newly introduced failures cannot be silently accepted.
- Docker environment support for `WASP_V19_FORCE_LEGACY` and `WASP_V19_PERF_ENABLED`, both retaining safe defaults.

## Deliberately unchanged

Full legacy `/api/tracks` response, existing browse/search, player and queue, delist and privacy checks, Cloudflare D1 tables, HIVE synchronization, music scanner, mount paths, network routes and WASP Mobile.

## Testing performed on the supplied source

- Focused boot/profile/v19 checks passed.
- Full Node suite on v18.10.5c baseline: **532 passed / 34 failed** (566 total).
- Full Node suite on the initial v19 candidate: **542 passed / 34 failed** (576 total); **no new failing test names**. v19 gained additional endpoint tests after that full run; the release gate must run again on the final package.
- Response-header parity, fail-closed defaults, absence of session/database access on status API, no timing of private routes, and 100 parallel stateless status requests tested.
- Browser-reported timings are opt-in; no network telemetry service added.

**Not yet executed:** production-like Docker and Cloudflare integration, actual WASP 50k/100k-track benchmark, live `nullsec.site` test, scanner restart soak, or rollback rehearsal. This is not proof that production deployment is risk free.

## Rollback

1. Disable `WASP_V19_PERF_ENABLED` and keep `WASP_V19_FORCE_LEGACY=1` to stop added timing headers without changing the player.
2. If runtime stability is affected, redeploy the **exact previous v18.10.5c image or commit**, preserving all existing mounts, environment secrets and D1.
3. There is **no schema migration or scanner schedule change** to reverse. Do not restore or reset live D1 or music folders.

## Release title

`WASP v19.0.0 — Performance Baseline & Safety Switches`
