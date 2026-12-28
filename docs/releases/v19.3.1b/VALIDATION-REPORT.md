# WASP v19.3.1b validation report · 2026-12-29

Source was WASP-v19.3.1a-FULL-GITHUB-ROOT-READY.zip with SHA-256 973f34f67c9ef778d4560d72c9a4c5e809aca128e03188e3109cc4367bf04340.

## Evidence from the deployed predecessor

User-provided ZimaOS direct and public bridge three-sample median totals were 6.26 and 1678.62 ms for HTML, 23.10 and 1318.26 ms for app.js, and 13.61 and 1041.79 ms for style.css. One external browser reload reached HTML completion at 11.187 s, first paint at 15.572 s, first API at 17.953 s and Home at 19.253 s. The public route adds delay. These observations do not isolate one network hop or predict v19.3.1b results.

## Local verification

| Check | Result |
| --- | --- |
| Node v24.24.0 offline regression gate on exact predecessor | 136 files, 682 tests, 648 passed, 34 inherited failures |
| Same gate after candidate build | 137 files, 688 tests, 654 passed, identical 34 failures, zero new |
| Critical v19 and legacy startup/profile subset from workflow | 83/83 passed |
| Delivery suite | 6/6 passed including changed dependency, repeat build, forced fallback, invalid file, cache scope and live network configuration |
| SQLite shadow and search fixtures | Both 100,000-track runs completed, FTS fixture returned 1,000 matches |
| Version sync, docs build, frontend build, changed JS syntax and shell syntax | Passed locally |
| Python check against Worker handler with fixture ASSETS on loopback | Off and on passed including five hashes |
| Qt WebEngine fixture | Mocked API Home reached bootstrap-ready with nine PNG navigation images detected and no full catalogue requests. Separate delayed playlist tile fixture loaded ten images and accepted mosaic and custom clicks twice each. |

The embedded engine initially rejected logical assignment syntax. Generated code now expands those expressions. The browser harness also supplied replaceChildren and Array.at compatibility shims, excluded the remote font and used synthetic data. Those shims are outside the release. This check does not verify an unmodified older browser, live policy, real audio or production caching.

## Build output

The initial graph linked 27 modules and combined three local stylesheets. Generated script, CSS and navigation module were 491,243, 224,537 and 91,229 bytes before compression. The WebP loader was 211,448 bytes versus 769,267 bytes and retained 100 frames, a two-second loop and infinite repeat. The WebP logo was 7,956 bytes. These are file sizes. The original assets remain for fallback.

No live Docker build, Portainer action, GitHub Actions run, AWS change, production load test, live rollback or matched post-deploy speed test was performed. Test Node 22 in CI and confirm both Wrangler asset routing and browser cache behavior after deployment. M4 stays open.

## Inherited failures by baseline name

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
