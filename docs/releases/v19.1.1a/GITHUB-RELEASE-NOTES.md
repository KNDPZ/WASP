# WASP v19.1.1a — Production Activation Readiness & Safety Audit

**Base version:** v19.1.1  
**Release type:** Read-only, admin-gated production preflight (no automatic activation)  
**Release status:** Source-tested candidate; live validation and release approval pending.

## What's New

### 1. Administrator-only v19 readiness report
- Added `GET /api/admin/v19/readiness` for authenticated WASP administrators only.
- Works while `WASP_V19_FORCE_LEGACY=1` and all experimental APIs are disabled.
- Reports presence of the two catalogue indexes, four FTS5 search objects and the completed-backfill marker.
- Reports currently effective Fast Home/query/search switches without exposing raw environment variables or secrets.
- Explicitly distinguishes **structural readiness for controlled testing** from end-to-end approval. It never declares the production deployment approved.
- Uses a bounded number of read-only SQLite/D1 schema and settings queries; no `CREATE`, `INSERT`, `UPDATE`, `DELETE`, scan, backfill or index migration in the new handler.
- Guests receive HTTP 403 without executing database readiness queries. Responses use no-store caching and include no user, track or credential records.

### 2. Read-only remote smoke probe
- Added `scripts/v19_activation_probe.mjs`, runnable with Node.js 22+.
- Makes only `GET /api/version`, `GET /api/v19/status`, and `GET /api/v19/capabilities` requests.
- Requires only a trusted WASP origin, with no credentials, URLs containing parameters, or server secrets.
- Reports the effective mode and availability of public experimental endpoints without modifying server settings or databases.

### 3. Controlled activation and emergency fallback runbook
- Added an operator checklist for **production-only** environments, with explicit backup/restore, schema verification, phased switches, browser tests, acceptance criteria and stop conditions.
- No automatic activation, FTS rebuild, Docker redeployment, database migration or config mutation is performed by this release package.
- The default legacy loader and all v19 feature flags remain unchanged.

### 4. Compatibility and release discipline
- Maintains existing `/api/tracks`, `/api/playlists`, audio endpoints, session/authentication, HIVE federation, social profiles, delist behavior and saved queues.
- Preserves Docker mounts, scanning schedule, persistent music, Cloudflare bindings and WASP Mobile.
- Version labels and asset query versions synchronized to v19.1.1a.
- Adds readiness safety checks to the GitHub v19 validation workflow, a summary in the administrator documentation viewer, plus the mandatory release checklist and current v19 roadmap.

## Testing
- Readiness-specific test suite: 8/8 passed (admin access, guest denial, missing indexes, partial indexes, structural-ready-but-not-approved state, failed probes and read-only contract).
- Core v19 and boot/profile focused suite: 81/81 passed.
- Full regression: 628 tests, 594 passed, 34 inherited failures; zero newly failing test names. Exact-base ZIP checks: see `VALIDATION-REPORT.md`. Inherited failures are not to be described as resolved.

**Still pending:** Actual production administrator/browser verification, real D1/SQLite index contents and costs, a recoverable backup, Docker redeploy, live audio/queue/peer tests, production performance comparison, and rollback rehearsal. **No live feature activation has been performed.**

## How to prepare production
1. Confirm `GET /api/version` and `/api/v19/status` match this installed release and existing flags. Make sure your working GitHub commit exactly matches v19.1.1 before applying the delta ZIP.
2. Keep the existing Docker image and code commit, save the Portainer stack/env settings, and verify an appropriate D1/database and persistent-data backup with a documented restore path. Never print credentials.
3. Deploy the app code with `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_SEARCH_APIS=0`, `WASP_V19_FAST_HOME=0`, and `WASP_V19_GROUP_APIS=0`.
4. Sign into the same-origin WASP administrator account and inspect `/api/admin/v19/readiness`. A 403 as guest is expected.
5. If any index or backfill marker is missing, **STOP**. Do not enable fast mode. Test migrations against an isolated copy of the database and verify recovery first; apply no SQL automatically on your only production instance.
6. Once index/data parity and backup/rollback are proven on an isolated copy, stage API switches incrementally. Use the detailed `ACTIVATION-RUNBOOK.md`.
7. Enable Fast Home for a short, supervised maintenance window only after completing all release gates. Test guest and authenticated playback before promoting it to all users.

## Emergency rollback
For a **configuration-only** fallback, restore `WASP_V19_FORCE_LEGACY=1` and `WASP_V19_FAST_HOME=0`, then redeploy settings if your hosting method requires it. You can force legacy for one browser visit with `?wasp_fast=0`. The previous v19.1.1 Docker image/commit must be retained for code rollback. Do **not** revert D1 by blindly restoring a stale backup; that could erase user activity since the backup.

## Known limitations
- The added report checks structural preconditions only. Index names/marker present is **not proof** the FTS index contains correct data or that performance and playback will work.
- This version does not by itself speed up `nullsec.site` or turn on indexed search/Fast Home.
- No staging server is currently configured by the operator, so controlled browser and D1 activation tests remain unverified.
- The 34 previously known full-suite failures still require classification.

## Next milestone
Activation gates and controlled enabling of v19.1.1 features are prerequisites for **v19.2.0 — Progressive Browsing**. After Fast Home passes live smoke testing, continue to progressive artist/album/playlist paths with a fallback strategy.
