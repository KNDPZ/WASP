# v19.3.1i local validation

No production deployment or public-domain tests were performed.

- Node 24 ran 738 tests in 146 files. 704 passed with the same 34 failures as h3. Route assertions now include Radio. The isolated boot fixture declares the new switch and Instant Library state. No baseline exclusions were added.
- Local Worker with SQLite passed Radio off and on, including a chart seeded with one listen, local and indexed HIVE selection, genre, decade, status, limit checks and anonymous playback metadata. Unit tests checked delists, peer health, stale peer exclusion, mode validation and bounded outputs. Library, hardening, delivery and community fixture checks passed.
- Qt WebEngine used the packaged browser bundle, actual status, capabilities and Radio handlers with a local SQLite fixture. Other startup services were simulated. A local WAV played with autoplay enabled. Direct Radio generated 20 decade tracks and playback reached 2.10 seconds. Home to Radio generated 20 artist tracks and playback reached 1.70 seconds. These are playback positions, not time to first sound. No exact full tracks, playlists or user-playlists endpoint appeared in either request log.
- Single-run synthetic SQLite sample with 150,682 tracks and 5,000 generated singer names. Artist selection took 206 ms, genre 163 ms, decade 251 ms and random 19 ms. Each returned 20 items in about 4.5 KB of JSON. The one-entry chart took 29 ms. These local measurements exclude bridge, real peer streaming and provider latency.
- Archives checked for integrity, h3 overlay reconstruction, unchanged guest worker code, h3 notice and default slides.

Pending checks include real D1 limits and timing, member playlist writes, music continuity, peer relay, cold and warm browsers, long-term health and rollback.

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
