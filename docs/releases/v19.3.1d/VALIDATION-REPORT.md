# WASP v19.3.1d · Validation report

Exact input WASP-v19.3.1c-FULL-GITHUB-ROOT-READY.zip SHA-256 45d9fbed89f32f5c56f459f1eb0ec078ecd73179b8213d8e66aa0ed0f1eeb3c1. Observations below are local to the build environment.

| Check | Evidence |
| --- | --- |
| Baseline offline, Node 24.24.0 | 138 files, 694 tests, 660 passed, 34 inherited failures |
| Candidate offline after build | 139 files, 703 tests, 669 passed, identical 34 inherited failures, zero new |
| Focused tests | 9/9. Opt-in, session isolation, artwork, 103-song assembly, stale cancellation, hidden and blocked rows, survivors, queue order, indexed peer eligibility, primary placement, bounds and Worker GET gating |
| Existing critical subset | 83/83. Three route assertions updated to include user and userplaylist bookmarks. The known failure list was unchanged. |
| Index fixtures | 100,000 synthetic tracks. Artist and album comparisons matched 100 groups each, group index used, indexed search returned 1,000 matches in the fixture. |
| Frontend | Version sync, docs and 28-module build. Loopback Worker delivery off and on passed for frontend assets. |
| Collection script | Both modes passed against local Worker and synthetic SQLite with one indexed peer, server and public user data and one missing peer entry. |
| Offscreen Qt browser | Bundled JS with mocked HTTP data. One public card, then 50 rows and 54 after Load more. Play All fetched two detail pages and saved 54 IDs in the tab session. No full tracks request in this fixture. No real media playback tested. |

An early test exposed an unavailable-count error for hidden rows. The corrected code counts unresolved and filtered entries while omitting hidden metadata. The final focused and regression runs include this case.

## Limits

The suite is green relative to the inherited list only. This environment did not run GitHub Actions, a Docker image build, production D1 or an operator-authenticated session. Live storage trends, mobile UI, artwork, real streaming, editor and copy behavior, failure injection, session changes during playback, concurrency and rollback remain operator checks. v19.3.1c live evidence is recorded separately in the roadmap.

## Inherited failing test names

- 18.5.0d version and Portainer stack identity stay consistent
- 18.6 release preserves Portainer mounts and updates public/admin version
- 18.8 version metadata, public cache keys and Portainer identity are consistent
- Bio auto-loads owner telemetry, preference panels live in Account settings, guest route remains public
- Build script synchronizes Worker, sidebar, and asset cache versions
- Extreme or malformed speeds are safely normalized
- Featured sample retains HIVE seven-slide ordering and CTA links
- Recent refresh is independent of player and supports spinner through background loads
- WASP release metadata and existing Portainer identity are retained
- account modal offers bio, find users, account and combined connection tabs
- browser integrates uncapped release selection and album-detail fallback
- correct hotfix version and cache-busted playlist module
- guest navigation hides owned playlists and account settings on mobile and desktop
- guests can open Find Users without the account sign-in gate
- hotfix upgrade declares 18.9.8c and includes user supplied spinner unchanged
- installed release comes from the running Worker and uses numeric versioning
- legend and cache-busted asset version mention the updated heatmap behavior
- public cache-busting versions match the release
- relative scale is applied to days in the rendered heatmap
- release and deployment identity changed only in version
- release is cumulatively based on 18.9.8b and has synced asset versions
- release is directly based on 18.9.7d but includes 7e reorder and animation functionality
- release labels and docs are updated to v18.9.2
- release marquee displays the current version and its release title
- running Worker version endpoint works without D1 or R2 bindings
- scanner resumes cached playback before serving requests and completes roots independently
- small visual-only release updates version, CSS and JS cache-busting
- social profile is loaded lazily; main module has no static dependency
- standalone boot watchdog explains stalled startup without erasing loading state
- tests/v14_0_2_refresh_crons_peerplays.test.mjs
- the repaired app and top-level asset use the current release label
- v18.1.2 auth, action history excludes secrets, clear is admin-only and audit records clearing
- v18.5 browser integrates debounced search, index invalidation and persistent player
- v18.8.0c release identity is consistent with unchanged Docker service and ports
