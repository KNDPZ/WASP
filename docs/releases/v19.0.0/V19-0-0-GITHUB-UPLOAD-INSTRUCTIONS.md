# WASP v19.0.0 — GitHub Update Instructions

This is the **first v19 release candidate**, based exactly on WASP **v18.10.5c**.

## Before applying

- Confirm the currently deployed **Git SHA** using `GET /api/version`, and save the working container image/commit reference and Portainer stack configuration.
- Confirm the GitHub working copy is v18.10.5c and that there are no uncommitted changes. If main has changed since that baseline, **do not blindly copy this patch**: compare/rebase against the newer source first.
- Preserve all environment values, read-only music mounts, Docker volumes, D1 data, scanner cache and user data. This package does not update those resources.
- Stage it on a separate Worker/Docker stack with an isolated synthetic DB; never connect integration tests to the production writable database or media folders.

## GitHub upload

1. Extract `WASP-v19.0.0-GITHUB-UPDATE-ROOT-READY.zip` in a dedicated version folder.
2. Copy its contents to the **same paths** in your existing `KNDPZ/WASP` Git worktree. Do not delete unrelated project files. `docs/releases/v19.0.0` keeps the repository housekeeping layout.
3. Inspect the diff. It should only add the v19 measurement/validation files, update version strings and insert instrumentation; it must not modify audio, scanner logic, playlists, D1 schema or music mounts.
4. Commit as `chore(v19): performance baseline and fail-closed safety switches` and push **only after the isolated tests and rollback rehearsal pass**. The new `WASP v19 release validation` GitHub Action is a source-level validation gate, not a substitute for deployment tests.
5. Build a **staging** Docker image from the candidate, not the running production container. Test unmodified `/api/tracks`, `/api/playlists`, authentication, audio, delists, navigation, worker logs, and startup diagnostics.
6. Benchmark LAN vs `nullsec.site` in staging using the same library fixture, before deciding whether this is ready for live production.

## How to measure (after staging deployment)

- Open `https://YOUR-WASP-HOST/?wasp_perf=1#home` in a fresh browser context. The `wasp_perf` query is only a local browser toggle; it is **not** sent to an analytics service.
- Inspect the existing boot report or type `window.__waspV19Perf.report()` in Developer Tools after startup. Record initial requests, header time, complete transfer, parse tail and player-ready time.
- By default the Worker does **not** add `Server-Timing`. To add safe backend timing, set `WASP_V19_PERF_ENABLED=1` for the staging Worker/Portainer environment and redeploy that process. The default is `0`.
- Check `/api/v19/status`. Expected `mode: legacy`, `forceLegacy: true`, all future features `available:false` and `enabled:false`.
- `WASP_V19_FORCE_LEGACY=1` (the default) keeps future experimental fast-loading paths disabled; no such paths ship in this release.
- Compare 3 cold and 3 warm startup measurements on LAN, through AWS/Tailscale, and with optional timing on/off. Record transferred bytes from Network rather than confusing decoded bytes with wire size.

## Release gate

Critical tests, baseline-v19 differential regression check, source and Docker syntax checks, isolated staging API/browser tests, non-migrating data tests, 50k/100k and scanner soak as appropriate, and previous-image rollback rehearsal must pass before a live production update. If those tests are not available, label the build a **release candidate**, not production-approved.

## Immediate rollback

Disable `WASP_V19_PERF_ENABLED` to remove timing headers. If a deployment fault occurs, restore the saved v18.10.5c image/commit with the existing D1 and mounted media; there is no database or scanner migration. Test audio and session again. Never delete production volumes or use destructive DB restoration as a code rollback.
