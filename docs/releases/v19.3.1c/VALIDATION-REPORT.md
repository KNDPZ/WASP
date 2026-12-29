# WASP v19.3.1c · Validation report

The exact baseline WASP-v19.3.1b-FULL-GITHUB-ROOT-READY.zip had SHA-256 b9b13de6f29e92a8c236de20c6cbbbed10f5b2a7bd5f9b65e4a5216e846f0853. Operator-provided forensic output showed 4,410 files, 4,399 matched entries and 4,397 expired entries totaling 51.295 GiB. Tracks accounted for 50.422 GiB. This establishes the affected routes and retained responses, without identifying the exact reason the runtime retained them.

## Local evidence

| Check | Result |
| --- | --- |
| Exact baseline, Node v24.24.0, offline | 137 files · 688 tests · 654 passed · 34 inherited failures |
| Candidate after build, same environment | 138 files · 694 tests · 660 passed · identical 34 inherited failures |
| Focused runtime tests | 6/6 including four nested Python tests |
| Critical subset from GitHub workflow | 83/83 |
| 100k shadow and FTS search fixtures | Both completed locally |
| Worker delivery checks on loopback | Off and on passed using synthetic asset bindings |
| Build | Version and docs sync, 27-module frontend, changed JS syntax and Docker shell syntax checked |
| Cache maintenance | Synthetic file-count rehearsal removed 4,397 expired files and left two current and 11 unmatched files. D1 fixture unchanged byte for byte. Repeat found zero eligible entries. |

The separate rehearsal used small disposable blobs and real SQLite files. Docker commands and status checks were simulated. The preview does no deletes. Refusal fixtures covered links and triggers, and mocked startup was invoked after failed preflight integrity. Shared blobs, unknown routes and invalid timestamps were preserved. An early regression flagged unsupported redirect mode in the added admin handler. It was corrected before the final suite. No new known-failure exemptions.

Unverified work includes the real Docker build, package registry resolution, GitHub CI, real volume and maintenance downtime, storage recovery, real admin UI, local trace opt-out and peer recovery under load. The host utility does not delete observability history. No command was executed on the operator's host. Production M4 acceptance remains pending.

## Baseline failures retained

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
