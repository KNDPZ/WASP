# WASP v19.1.1b — Checklist

## Completed by source implementation
- [x] Removed query-string rejection from admin readiness route.
- [x] Kept existing role-based access; guests do not cause index reads.
- [x] No read/write migrations, scanner, music player or API payload changes.
- [x] Version labels and asset query identifiers set to v19.1.1b.
- [x] Targeted and full regression tests verified and recorded (see VALIDATION-REPORT.md).
- [x] Exact-base changes-only ZIP reproduced and integrity-verified (packaging verification).

## Required before live deployment
- [ ] Confirm Git SHA and version v19.1.1a of the branch being updated.
- [ ] Preserve previous image/source, persistent Docker volumes/config and ability to roll back.
- [ ] Run GitHub validation workflow; review 34 inherited failing tests and ensure no new critical failures.
- [ ] Live deployment approved during maintenance window; no optional v19 flags/migrations changed.

## After live deployment
- [ ] Confirm `/api/version` and `/api/v19/status`.
- [ ] Guest readiness request returns 403; admin readiness (with/without harmless query) returns 200.
- [ ] Admin report has no credentials, `productionApproved:false`, and no migrations were run.
- [ ] Smoke-test playback, search, profiles, playlists, HIVE and no unexpected scan.
- [ ] Verify ability to fall back to v19.1.1a code and original legacy loading.
- [ ] Only after index/FTS validation and safe backup/restore, consider separate Fast Home activation.

**Release is not live-verified or production-activation-approved.**
