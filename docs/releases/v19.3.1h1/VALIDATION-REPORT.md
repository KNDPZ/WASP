# WASP v19.3.1h1 validation report

Local source and fixture evidence only. No live deployment or real third-party code execution.

- Node 24 regression comparison ran 736 tests in 145 files. 702 passed. The 34 inherited failures match h0, with zero new failures.
- Worker and SQLite simulated LAN admin save on a rewritten internal URL. Missing, foreign-session and cross-site proofs were rejected. Member and admin HTML omitted the tag. The local deployment probe passed with guest ads off and with a synthetic 156-byte worker and guest head script.
- Unit checks covered exact bytes including BOM and CRLF, guarded push, signed worker retirement, guest head placement, fallback assets, secondary frames, ranking navigation, private playlist exclusion and release ordering.
- Local hardening, delivery and library probes passed. Qt WebEngine fixture showed a framed guest tag and notice, removed guest UI on simulated sign-in and retained the audio element. A post-artwork hit test reached the play button.
- ZIP integrity, h0 overlay reconstruction, unchanged slides and baseline list checked during packaging.
- Pending on the real server are Portainer rebuild, proxy and HTTPS checks, provider verification, push permissions and delivery, browser navigation, audio continuity, sustained health and rollback rehearsal.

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
