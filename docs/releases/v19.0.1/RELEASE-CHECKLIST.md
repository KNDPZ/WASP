# WASP v19.0.1 — Live server release checklist

**Current status:** SOURCE-TESTED RELEASE CANDIDATE; **NOT PRODUCTION-APPROVED**.  
**Target baseline:** v19.0.0. **Next milestone:** v19.0.2 indexing and parity.  
**Current test evidence:** 557 passed, 34 pre-existing failures, zero new failure names; 100k SQLite fixture; no Docker or real D1 validation.

## Implementation checklist
- [x] Preserve `/api/tracks`, `/api/playlists`, music player and active legacy startup path.
- [x] Add shadow-only, read-only v19 bootstrap, track, server playlist, artist and album endpoints.
- [x] Bound page sizes, use deterministic keyset cursors and return 409 when revision or policy changes.
- [x] Hide tracks where delist search visibility is disabled; retain delisted markers where visibility remains allowed.
- [x] Reject malformed/oversized pagination parameters and use no-store API responses.
- [x] Add a hard-off configuration default in both Docker Compose and startup script.
- [x] Update visible version labels, API status, asset cache references and GitHub workflows.
- [x] Include v19 roadmap, release notes, checklist, rollback and exact-base manifest in ZIP.

## Verification performed
- [x] New native SQLite fixture tests for local track paging, ordering ties, duplicate prevention and cursor validation.
- [x] Deletion/visibility policy tests, revision and policy mismatch tests.
- [x] Playlist privacy tests (server playlists only, no private account data).
- [x] 100k-track SQLite fixture confirms track pages are limited to 100 records.
- [x] Real Worker API routing and GET-only access checked with isolated SQLite-backed D1 adapter; default feature gates tested.
- [x] Existing v19.0.0 timing/status tests and startup/profile targeted tests pass.
- [x] Full native Node regression gate: 557 passed / 34 known failures / 0 new failure names.
- [ ] Run actual Cloudflare D1 query plan and rows-read budgets on 50k/100k isolated data (especially grouped album/artist queries).
- [ ] Complete full WASP Docker image + actual Worker integration checks in staging.
- [ ] Complete guest/user/admin end-to-end browser and real audio continuity tests.
- [ ] Run real 1/10/25/50/100-client load and 10–30-minute soak, offline peers and proxy failure injection.
- [ ] Confirm no scan on restart and RAM/boot-drive usage remain in budget on ZimaOS.
- [ ] Classify 34 pre-existing failures and ensure no unresolved critical issue.

## Pre-production gate (must ALL be checked by operator)
- [ ] Confirm actual deployed SHA and reconcile GitHub main baseline.
- [ ] Preserve current Docker image, env variables, music mount source paths and persistent volume backup.
- [ ] Prove legacy endpoints byte/semantic-compatible in a staging replica.
- [ ] Prove the kill switch (`WASP_V19_FORCE_LEGACY=1`) fully disables new query APIs.
- [ ] Run DB budget tests and ensure no D1 quota spikes or boot drive growth.
- [ ] Rehearse rollback to the exact previous image while keeping all existing data.
- [ ] Approve deployment to the live server after reviewing documented evidence.

## Post-deploy gate (not executed)
- [ ] `/api/version` reports v19.0.1 and the expected commit SHA.
- [ ] `/api/v19/status` shows disabled experimental query APIs under default configuration.
- [ ] All legacy Home, Search, Songs and Playlists pages work as before.
- [ ] Play, pause, seek, queue, local/peer audio, login/logout, social profiles and delists work.
- [ ] Scanner restores unchanged folder-index cache; no unexpected full rescan.
- [ ] Measure startup LAN vs nullsec.site, API response sizes, D1 quotas, CPU/RAM and 5xx errors.
- [ ] Observe health and keep rollback available throughout the monitoring period.

**Stop conditions:** unexpected scan, audio loss, delist/permission leak, data loss, new critical test regression or unsustainable D1 reads. Source-only tests are not proof of production readiness.
