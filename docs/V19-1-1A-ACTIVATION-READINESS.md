# WASP v19.1.1a — Production Activation Readiness & Safety Audit

The experimental v19 catalogue APIs, search and Fast Home remain **disabled by default**. This release is an admin-only readiness assessment, **not an automatic activation**.

## New diagnostic

While logged in to WASP as an administrator, visit `GET /api/admin/v19/readiness`. The result reports whether the indexed-catalogue and FTS5 schema prerequisites are present and whether the server-side switches are active. It contains no music tracks, credentials or user information and does not perform any index rebuild or scan.

`structureReadyForControlledTests=true` is NOT production approval. It proves only that named database objects and the FTS backfill marker were found. Index contents, data parity, delist behavior, D1 query costs, real browser audio and rollback still need direct validation.

## Existing operation

The full `/api/tracks` loader remains active unless the operator separately enables Fast Home, after a database backup and validated test on an isolated database copy. Disable experimental behavior by setting `WASP_V19_FORCE_LEGACY=1` and `WASP_V19_FAST_HOME=0`; deployment configuration may need to be restarted to apply the change.

Complete documentation, checklist, release notes and the production-only activation runbook are in `docs/releases/v19.1.1a/`. Progress tracking remains under `docs/roadmap/V19-PROGRESS.md`.
