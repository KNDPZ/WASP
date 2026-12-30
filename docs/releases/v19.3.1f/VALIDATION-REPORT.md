# WASP v19.3.1f validation report

Source base WASP-v19.3.1e-FULL-GITHUB-ROOT-READY.zip SHA-256 6f95edd5ca14174e2777cb3a51114e124ff4660df54db97952641ec6a3f8e246.

| Evidence | Result |
| --- | --- |
| Local Node 24.24.0 regression comparison | v19.3.1e had 677 passes out of 711. Candidate had 682 passes out of 716 across 142 files, same 34 failures, no skips, no new failures. |
| Critical startup and profile subset | 83 passed |
| Added tests | Five passed for activation, health boundary, scoped writes, artwork expiry and relay access including 404 after removal, 451 on policy denial and 200 on restoration |
| Mocked refresh and SQLite transaction | Recovered a previous sync error, handled HTTP 503, reused an unchanged revision, rolled back a mid-sync revocation and refreshed after permission returned |
| Local Worker and synthetic database | Delivery, rich details and peer checks passed off and on. One indexed synthetic peer. |
| Offscreen Qt browser and fake responses | Built bundle rendered artist, discography and album. Saved queue size 104. Zero full tracks, playlists or user-playlists requests observed. No real audio test. |
| Packaging | Version sync, admin docs, frontend build and shell syntax. ZIP validation checks every file, update overlay equivalence, prior known failure list, default featured HTML and stylesheet. |

The operator's live results cover v19.3.1e only. No v19.3.1f Docker build, hosted CI, remote D1, real bridge, live playback, repeated missing images, outage, rollback, CPU trend or storage soak was verified. See RELEASE-CHECKLIST.md for promotion conditions.

## Inherited failures compared by name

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
