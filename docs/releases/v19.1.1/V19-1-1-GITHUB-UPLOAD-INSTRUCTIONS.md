# WASP v19.1.1 — GitHub / Staging Installation

## Source basis
Changes-only ZIP is based **exactly** on WASP v19.1.0 full-source ZIP. Avoid mixing it with v19.0.2, v18 or a newer Git checkout. The full-source ZIP is the recovery source reference; do not delete the existing deployed version.

1. Confirm your GitHub working tree exactly matches v19.1.0. Save its commit SHA, relevant deployment image digest and live environment configuration.
2. Extract the update ZIP and overlay its **relative paths** onto a clone of that source. Upload the changed files to GitHub and run `.github/workflows/wasp-v19-release-validation.yml`.
3. Review the validation report. Do **not** call a source-validated build production-safe until D1, Docker, browser and rollback gates are recorded.
4. Deploy to an isolated staging Worker/Portainer stack with separate testing data and music mounts. DO NOT apply SQL index migrations automatically to the live D1 database.
5. Keep v19 flags OFF in the initial staged image, confirm the previous loader plays and delist/guest routes still work.

## Enabling Fast Home in staging after indexing

Test and apply `migrations/v19_1_0_fts_search.sql` and the explicit v19.0.2 SQL index statements from `src/v19-indexes.js` **only on a backed-up staging database first**. Confirm the search index readiness marker and track/artist indexes; verify exports/restores and D1 read/write cost.

Then set these four environment variables in the staging Worker or Portainer stack:

```env
WASP_V19_FORCE_LEGACY=0
WASP_V19_QUERY_APIS=1
WASP_V19_SEARCH_APIS=1
WASP_V19_FAST_HOME=1
```

`GET /api/v19/status` should report `features.fastHome.enabled=true`. `GET /api/v19/capabilities` must report `resources.fastHome=true` **and** `resources.search=true`. Otherwise the browser will safely use the legacy loader.

Compare `/#home` (fast eligible) and `/?wasp_fast=0#home` (forced legacy). Measure cold cache and returning visits with browser Network tools; test recent-song playback, search, pending playlist navigation, 12-track queue restoration, >12 queue legacy fallback, anonymous/account navigation and guest delist behavior.

## Emergency rollback

Set `WASP_V19_FORCE_LEGACY=1` (and optionally `WASP_V19_FAST_HOME=0`) then redeploy environment settings. No new v19.1.1 SQL migrations are needed for the app release itself. If necessary restore the previous image/commit; maintain database additive compatibility. Do not wipe Docker volumes, delete playlists or rescan music to revert frontend behavior.

**Not live-approved until real staging smoke tests, rollback rehearsal and documented operator approval.**
