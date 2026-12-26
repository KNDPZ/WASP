# WASP v19.1.1a — Release checklist

**Status: SOURCE-TESTED. NOT PRODUCTION-APPROVED. NOT ACTIVATED.** Exact base: v19.1.1.

## Implemented
- [x] Admin-only `/api/admin/v19/readiness` does not require enabling v19 queries.
- [x] Bounded read-only index/FTS-marker inspection; no SQL migrations, track scans, writes or credentials emitted by the new handler.
- [x] Separate `structureReadyForControlledTests` and `productionApproved:false` (cannot confuse database schema with live readiness).
- [x] Credential-free GET-only CLI smoke probe, no full-library or audio download.
- [x] Existing legacy startup, index search gate, browser/player, Docker volume mapping, and FTS migration manual-only behavior preserved.
- [x] Release notes, version labels, deployment instructions, roadmap and validation report included.

## Source evidence
- [x] 8/8 dedicated readiness tests; 81/81 v19, startup and guest-profile focused checks.
- [x] Full regression: 628 total, 594 passed, 34 inherited failures, zero new failing names (relative to baseline).
- [x] Exact-base ZIP hash verification, change manifest and archive integrity check passed during packaging (608 file-byte matches, no removed files).

## Production STOP gates / unverified
- [ ] Verify current GitHub SHA and running Docker image, settings and volumes.
- [ ] Confirm recoverable database backup (Cloudflare D1 Time Travel, plus independent restore rehearsal for FTS).
- [ ] Inspect live `/api/admin/v19/readiness` using a logged-in admin session and verify guest 403.
- [ ] Complete representative D1/SQLite search parity and query-cost verification against an isolated database copy.
- [ ] Verify browser playback, HIVE peers, 12+ queue fallback, profile/playlist access and delists after switching features on.
- [ ] Verify LAN/nullsec.site baseline, simultaneous visitors, RAM, D1 limits and scanner stability.
- [ ] Rehearse previous-image rollback and configuration emergency fallback.
- [ ] Classify the 34 inherited full-suite failures and confirm no critical unmitigated bug.
- [ ] Operator approves production activation under controlled conditions.

**DO NOT run any optional v19 SQL migration or flip Fast Home ON merely because a source test passed.**
