# WASP v19.3.1e · Validation report

Baseline WASP-v19.3.1d-PROFILE1-FULL-GITHUB-ROOT-READY.zip SHA-256 51d954397f94f04537449e5321e01e0c525c471fc799bdd4efd966a5b027e866.

| Local check | Observed result |
| --- | --- |
| Baseline offline | 140 files, 705 tests, 671 passes, 34 inherited failures |
| Candidate offline, Node 24 | 141 files, 711 tests, 677 passes, identical 34 failures |
| Focused tests | 6/6 including flags, aliases, guest performers, pagination, delists, HIVE loss, invalid inputs and stored metadata |
| Existing critical test subset | 83/83 |
| Worker loopback | Synthetic SQLite, both switch settings, 100+4 artist and album records, delivery off/on passed |
| Browser fixture | Qt offscreen with mocked data. Artist, discography and album opened, two detail requests per route. Saved queue length 104. No full track or playlist request. Bio, similar and enrichment requests observed. |
| Synthetic scale | One in-memory SQLite run with 150,682 synthetic tracks took 141 ms for the first artist page and 37 ms for an album. These are single samples and exclude network and live provider costs. |

The checked-in regression allowance is unchanged. Real GitHub checks, Portainer, stage API, audio streaming, artwork, mobile, account and peer transitions, real gallery content, D1 quota, mixed catalogue parity and rollback require operator evidence. The preceding profile patch was confirmed by the operator separately. Peer playlist coverage remains open.

## Inherited failing tests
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
