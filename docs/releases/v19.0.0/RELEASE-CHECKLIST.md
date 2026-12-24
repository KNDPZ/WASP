# WASP v19.0.0 — Release checklist

**Status:** Source-tested release candidate; **NOT production-approved**.  
**Tracker updated:** 2026-12-25.  
**Baseline:** v18.10.5c.  
**Scope:** Performance instrumentation and default-disabled future-mode controls; no catalogue-loader replacement.

## Implemented (source-level)
- [x] Add opt-in client startup timing measurements.
- [x] Add optional server timing for startup APIs (off by default).
- [x] Measure catalogue transfer, parse and index/render milestones.
- [x] Keep original `/api/tracks` response contract unchanged.
- [x] Keep legacy startup mode as default.
- [x] Preserve scanner, audio player, D1 schema and music mounts.
- [x] Include GitHub safety / regression validation workflow and synchronized version metadata.
- [x] Prepare update ZIP, full source ZIP, release notes, deployment/rollback instructions and validation report.

## Verification evidence (from development report)
- [x] Focused tests passed: 31/31.
- [x] Differential suite: v19.0.0 = 544 passed, 34 failed; v18.10.5c = 532 passed, 34 failed; no new failure names reported.
- [x] Browser timing collector exercised in Chromium at desktop and 320px widths (not a full signed-in WASP session).
- [x] Source-level ZIP / changed-file reproduction and packaging checks reported.
- [x] Basic status-request concurrency test reported (100 simultaneous requests without DB/music bindings).
- [ ] Investigate or formally classify all 34 pre-existing regression failures; no critical unresolved failures allowed.
- [ ] Full production-like Docker integration / restart / mounted-volume test.
- [ ] Cloudflare Worker and D1 integration test in isolated environment, including quotas and data integrity.
- [ ] End-to-end authenticated and guest browser tests, including playback, playlists, profiles, delists and federation.
- [ ] Large-catalogue tests (50k and 100k tracks), plus 1/10/25/50/100 concurrent users.
- [ ] Live route measurements: LAN vs nullsec.site, transfer sizes/compression, time to first byte and playable audio.
- [ ] Scanner memory/RAM pressure and boot-drive growth tests.
- [ ] Failure injection: offline peers, broken Tailscale connection, failed API responses.
- [ ] Rehearse rollback to the exact prior image/commit with data preserved.

## Before deployment (operator gate)
- [ ] Confirm GitHub main matches the release's expected source baseline; reconcile any extra commits.
- [ ] Build the immutable release image and record source SHA and image digest.
- [ ] Create and verify database/volume backup or equivalent non-destructive recovery point.
- [ ] Record current env vars, Docker mounts, ports, proxy settings and existing release identifier.
- [ ] Run isolated staging deployment and pass critical regression + functional tests.
- [ ] Verify no unapproved schema changes, scans, cache resets, or startup-path behavior changes.
- [ ] Confirm fallback flags and rehearsed rollback commands.
- [ ] Obtain explicit go/no-go for live deployment after reviewing evidence.

## After deployment (operator gate)
- [ ] Confirm correct version labels and exact deployed source SHA.
- [ ] Smoke test guest home, search, track playback, next track, account login/logout, playlists, user profiles, admin, delists and peers.
- [ ] Confirm music folders remain mounted and no unexpected full scan runs.
- [ ] Measure startup and API timings via nullsec.site and local access.
- [ ] Check Docker RAM/CPU, logs, D1 quota, 5xx errors and boot-drive usage.
- [ ] Confirm rollback remains immediately available and record the deployment outcome.

**Rule:** Never mark this release as production-safe solely because ZIP integrity or source tests passed. Only record actual checks performed.
