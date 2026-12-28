# WASP v19.2.1 — Validation report

Date: 2026-12-28. Node.js 24.24.0 with built-in SQLite. Baseline exact Library ZIP SHA-256 `9e10f62334f5d21b99b2b8fc339720f657a84c9811ccd404450f94df1550ee1e`.

## Regression evidence

| Suite | Total | Pass | Fail | Cancelled/skipped |
|---|---:|---:|---:|---:|
| v19.2.0b baseline | 650 | 616 | 34 | 0 |
| v19.2.1 candidate | 657 | 623 | 34 | 0 |
| New focused tests | 7 | 7 | 0 | 0 |

All 34 failed test names match exactly. No new failures. Current-version assertions in eight existing test files were updated only for the new version/label. Historical expected failures were retained. The existing 34 failures include obsolete version assertions plus UI, scanner and behavior checks; their presence does not establish that those features are production safe.

First unrestricted regression attempt was stopped by automatic review because it could contact an external IP. Both complete suites were then run with the same offline guard, preserving mocked fetch and loopback fixtures while blocking real external requests. No external system tests were run. Reproduce candidate with `node --import ./scripts/v19-offline-test-guard.mjs --test --test-timeout=20000 tests/*.test.mjs` (Node 24). Copy the same guard to the baseline to reproduce the baseline comparison.

## Focused evidence
- Default off, global rollback and missing schema fail closed.
- Initial saved shard indexing, unchanged chunks, updates/deletions and distinct origin IDs.
- Community permission, offline/stale health exclusion and local hidden/visible delists.
- 1,400 peer-track fixture, bounded paging, Unicode, malformed arguments and query/revision cursor rejection.
- Rejected injected routing/metadata and source-delisted records.
- Synthetic 94,000 local + 6,000 peer tracks: first 50-slot page returned 50 records with no network. One isolated run took 81 ms, which is not a production benchmark.
- Concurrent snapshot mutation during batch cannot publish old generation.

Syntax checks passed for changed Worker/browser files and Docker shell entrypoint. Version sync and admin release-doc bundle generated; default featured slides byte-identical (SHA-256 `5a92d51b4479b507ff477a2b76be551f45785355144a53052e6691df1cc0d9d7`). Full archive and update archive verified against source file hashes and CRC; update overlay on baseline verified equal to full candidate.

## Remaining validation
No live migration, D1 adapter/Cloudflare quota validation, real browser, peer relay audio, private network, actual host storage/RAM, concurrent traffic/soak, or restore rehearsal was performed. Stage 3 API canary is user-reported live PASS; browser verification remains pending. v19.2.1 is a source candidate only. FTS performs bounded result delivery but broad matches may require substantial DB work. Existing peer sync caps and cached coverage limitations remain. No claim of production approval.

## Matching inherited failed test names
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
