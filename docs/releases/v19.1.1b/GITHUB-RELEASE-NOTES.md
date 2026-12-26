# WASP v19.1.1b — Readiness Endpoint Query Compatibility Hotfix

**Base:** v19.1.1a (exact baseline required)  
**Type:** Narrow production diagnostic repair  
**Release status:** Source-tested candidate; live deployment and activation unverified

## Fixed
- Read-only `GET /api/admin/v19/readiness` no longer returns HTTP 400 when an incidental query string is attached by a proxy, tracking layer or copied link.
- Query parameters are intentionally **ignored**, not parsed, echoed, logged by the WASP handler or used in SQL.
- The same WASP administrator session check still guards the report. Guests receive HTTP 403, including when query parameters are present.
- Non-GET methods remain disallowed; the endpoint never performs migrations, writes, full catalogue reads or audio operations.
- Readiness reports continue to distinguish index *structure* from validated correctness and production approval.

## Unchanged
- No music-index migration, FTS backfill, music rescan, playlist or account modification.
- No changes to WASP audio playback, Docker paths, HIVE federation, delist rules, Fast Home or existing `/api/tracks`.
- `WASP_V19_FORCE_LEGACY=1` and all v19 experimental switches disabled remain the recommended production settings.
- The fallback loader remains the active startup path.

## Testing
- Dedicated full-Worker regression now covers query-bearing admin GET, guest denial, ignored parameters and read-only database inspection.
- Full source regression results and package reproduction are recorded in `VALIDATION-REPORT.md`.
- Live Docker, real DB result, browser audio, DB backup/restore and rollback remain **unverified** and required before enabling any v19 feature.

## Installation
1. Verify running version/source SHA matches v19.1.1a and take a usable rollback snapshot.
2. Apply the changes-only ZIP to that exact base, preserving relative paths.
3. Run GitHub validation and rebuild/redeploy the source through Portainer, maintaining current environment and volumes.
4. Confirm `/api/version` shows v19.1.1b.
5. Open `/api/admin/v19/readiness` as administrator; the result must be JSON with `database`, `flags`, and `productionApproved:false` rather than `Unsupported parameters`.
6. Confirm guest access returns 403 and music playback still works.
7. Share the readiness JSON **without any credentials** before planning separate index migration/activation.

## Rollback
Keep legacy mode active. Restore previous v19.1.1a image/source commit if the hotfix causes unexpected issues. Do not restore stale production databases or delete volumes.

## Roadmap
- v19.1.1 activation: Read-only readiness -> isolated DB copy -> verified migrations/backups -> API tests -> browser fast-start -> rollback rehearsal.
- v19.2.0 progressive browsing, v19.2.1 HIVE acceleration, v19.3.0 delta/browser cache, v19.3.1 artwork and network stabilization.
