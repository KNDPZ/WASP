# WASP v19.3.1h0 validation report

The candidate starts from the accepted 19.3.1h full archive (SHA-256 6f1656e158204382358646db064630aca8c923612aa19fc9c3200b21e9d08409).

| Check | Local result |
| --- | --- |
| Node 24 regression gate | 145 files, 732 tests. 698 passed and the same 34 inherited failures remain. |
| Guest config | Empty installation shows ads disabled. Saving a provider fixture persists the titled script, worker and notice. Session-aware responses suppress the config, frame and worker source for both authenticated roles. Cross-origin writes rejected. |
| Push | Synthetic worker listener test checked the guest state before a push and before displaying a late notification. |
| Public playlists | 26 interleaved local public and server cards across three pages sorted by date. Private playlist excluded. Primary peer fixture and owner-only reads also passed. |
| Community discovery | 33 fixture accounts, top-30 cutoff, public counts, private-only exclusion, and search for a ranked user. |
| Browser | Offscreen Qt WebEngine with local fixture tag. Guest frame and registration notice appeared. Simulated sign-in removed the guest UI and retained the audio element. A hit test after artwork load landed on the play button. |
| Release checks | h < h0 < h1 < i. Worker + SQLite public deployment probe passed with a ranked contributor and a mixed page. Hardening and library suites passed on loopback. Source, admin documentation and bundled assets generated. |
| Packaging | ZIP integrity and exact reconstruction from the h base checked. Existing playlist hover CSS and default feature slides retained. |

Real provider eligibility, actual impressions, background push, real authentication transitions, mobile touch, hosted GitHub CI, Portainer deployment, backup and rollback await live acceptance. Use the deployment guide. Older archived failure names are listed below.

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
