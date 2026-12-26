# WASP v19.1.1 — Mandatory Release Checklist

**State:** SOURCE-TESTED CANDIDATE; **DO NOT LABEL PRODUCTION-APPROVED**. Exact base v19.1.0.

## Implemented
- [x] Opt-in lightweight Fast Home uses bounded bootstrap; legacy full API remains unchanged.
- [x] Fast Home recent songs playable through existing queue/audio routing.
- [x] Indexed local search Home integration with cancel-on-new-query and 25-result pages.
- [x] Optional 12-ID queue restore via server-side delist-aware `/api/v19/resolve`.
- [x] Saved queues over 12 IDs fall back to legacy, never silently truncated.
- [x] Full-library navigation fallback preserves the mounted audio element; late failure restores cached local state.
- [x] Missing indexes, flags, server capability or bootstrap failure force legacy startup.
- [x] Docker and local Wrangler forwarding of `WASP_V19_FAST_HOME`, default OFF.
- [x] Version labels, documentation, tests and GitHub validation updated.

## Source/fixture evidence
- [x] Focused v19 startup, delist, capability, search and server Worker tests.
- [x] Isolated 100,000-track SQLite 12-ID indexed lookup, with query-plan check.
- [x] `src/index.js`, `public/app.js`, `src/v19-catalogue.js` syntax validation.
- [x] Baseline differential regression comparison; no new failure names.
- [x] ZIP integrity, manifest hashes, and exact-base reconstruction verified during final packaging (2026-12-27).

## Not yet verified — blockers to production approval
- [ ] Browser rendering/playback in actual Chrome/Firefox/mobile against staging. Local Chromium navigation here was blocked by administrator policy.
- [ ] True D1 staging index/read-cost and FTS5 backup/restore validation, including the complete v19.0.2 and v19.1.0 migrations.
- [ ] Docker/Portainer staging integration and Cloudflare Worker deployment test.
- [ ] End-to-end login/logout, guest profile routing, playlists, favorite/star state and delist policy while a song is playing.
- [ ] HIVE relay latency, slow/offline peers, duplicate source fallback, AWS/Tailscale route, and server restart recovery.
- [ ] 1/10/25/50/100 concurrent users, RAM/CPU/D1 quotas, 24-hour scanner soak and no disk growth on ZimaOS boot storage.
- [ ] Triage 34 inherited full-suite failures, with critical security and data-integrity classification.
- [ ] Backup current deployed image, D1 and config; rehearse rollback and verify music playback afterward.
- [ ] Record actual production installed Git SHA, `nullsec.site` LAN/AWS startup measurements and smoke-test evidence.
- [ ] Operator approval to activate Fast Home live.

## Release activation checklist
- [ ] Confirm current GitHub main exactly matches source base v19.1.0; otherwise rebase/review before applying patch.
- [ ] Back up D1, music references, user data, Docker volumes, server environment and previous container image.
- [ ] Leave `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_SEARCH_APIS=0`, `WASP_V19_FAST_HOME=0` initially.
- [ ] On **staging only**, install and verify v19.0.2 catalogue indexes, v19.1.0 FTS5 migration/backfill, database recovery, and `resources.fastHome=true`.
- [ ] Enable the four flags on staging (`FORCE_LEGACY=0`, `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1`), run direct API and browser tests.
- [ ] Verify `/#home` renders playable recent songs with **zero** `/api/tracks` requests; search routes use `/api/v19/search`.
- [ ] Verify direct `/ #artist`-style links, long queue restore and manual `?wasp_fast=0` use legacy without lost user data.
- [ ] Compare staging P50/P95 startup, browse and playback with legacy; promote only if metrics and safety gates pass.
- [ ] On live release, start flags OFF; enable after verified staging results and rollback readiness.

## Immediate rollback
1. Disable Fast Home (`WASP_V19_FAST_HOME=0`) and/or force the legacy path (`WASP_V19_FORCE_LEGACY=1`) and redeploy settings.
2. If necessary revert to the saved v19.1.0 image/Git SHA. Keep deployed D1 indexes if reverting application code; never drop FTS virtual tables blindly.
3. Confirm the previous Home startup, old `/api/tracks`, streaming audio, playlists, login and scanner remain functional. Any database restore must consider user writes since backup.
