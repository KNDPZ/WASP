# WASP v19.3.1g validation report

Source base WASP-v19.3.1f-FULL-GITHUB-ROOT-READY.zip SHA-256 904fb87d036f1093c7c64cde6b4ccbaf5c68d6e666b73a9f62e2cd3a4cb94b2d.

| Check | Result |
| --- | --- |
| Local Node 24.24.0 regression gate | 143 files, 720 tests, 686 passed, 34 inherited failures unchanged by name, zero new, skipped or cancelled. Prior build 682/716. |
| Critical startup and profile subset | 83 passed |
| Four new tests | Opt-in and rollback, out-of-order delists and identical polls, account reset with delayed playlist response, storage-denied fallback during account switch |
| Loopback Worker + SQLite | Combined hardening check off and on passed, including one synthetic indexed peer, rich detail, collections, anonymous private denial and five verified assets. Separate delivery and rich off checks passed. |
| Offscreen browser with mock data | Bundled artist, discography and album rendered. Six rich requests and saved queue of 104. Zero full tracks, playlists or user-playlists calls observed. No actual audio verification. |
| Monitoring | Simulated cgroup and file size fixture passed. Unavailable local fields returned null. Real container values pending. |
| Packaging | Source version sync, frontend and admin docs build, shell and JS syntax. ZIP integrity, update-equivalence, featured HTML, stylesheet and inherited failure list compared. |

The live evidence supplied covers v19.3.1f only. No hosted CI, real Docker rebuild, account-switch browser session, live outage, bridge playback, device comparison, resource trend or rollback was verified for v19.3.1g. The local suite used Node 24. GitHub and Docker target Node 22. See RELEASE-CHECKLIST.md.

## Inherited failures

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
