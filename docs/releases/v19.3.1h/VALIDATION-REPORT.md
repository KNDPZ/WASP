# WASP v19.3.1h — Local validation

Base WASP-v19.3.1g-FULL-GITHUB-ROOT-READY.zip with SHA-256 c34df432a0a5c637d44060b248764b0d7838c5888b44ca0e2420c0a01281e21e. Compare the deployed branch and any local edits against UPDATE-MANIFEST.json before overlaying.

## Reference and scope

In the supplied Navidrome archive, ui/src/playlist/PlaylistActions.jsx fetches the playlist tracks when the current list is incomplete, PlaylistShow.jsx handles paging and persistence/sql_search.go applies limits and offsets. WASP uses its own session-aware collection endpoint, page tokens and existing HIVE snapshots. The new normal Play path can begin before every page arrives. No matched Navidrome or commercial service performance measurement was made.

## Verified on fixtures

| Check | Result |
| --- | --- |
| Node 24.24.0 baseline gate | 144 files. 727 tests, 693 passed, 34 failures unchanged by name, zero new, skipped or cancelled. |
| Critical subset | 83 passed. Profile tests also passed after moving the page observer cleanup to hash changes. |
| New tests | 7 passed. Merged keyset pages, stale and hidden entries, private access, queue cancellation and ordering, later selection, account or intent switch, playlist filtering and unavailable peers. |
| Local Worker with SQLite | Library off/on and hardening off/on suites passed. Anonymous mine request denied. One synthetic indexed peer. |
| Offscreen Qt WebEngine | Mock authenticated session and empty bootstrap. HIVE shelf present, manual Home button absent. Opened owner playlist via scope mine, clicked Play all, requested /audio/s0, received playing and saved 70 queue entries with a delayed second page. Synthetic silent WAV and autoplay allowed in this harness. No human listening test. |
| Artist and album | Mock browser opened artist, discography and album, saved 104 queue items. Neither browser scenario requested /api/tracks, /api/playlists or /api/user-playlists. |
| Packaging | Version sync, browser and admin builds, shell and JavaScript syntax. Both ZIPs integrity checked and patch applied in memory against exact base. Default featured HTML, stylesheet and baseline list checked byte-for-byte. |

## Synthetic scale check

In-memory SQLite, 150,682 generated local tracks, one peer with 3,212 generated tracks, local expression index installed, no hidden rules, seven first-page handler reads per case. The playlist had 103 local entries. Times include server response parsing in-process. They exclude the network, Docker, browser, actual disk and audio. These small samples do not predict cold browser or production performance.

| First page | Median ms | Range ms |
| --- | ---: | ---: |
| HIVE songs | 15.62 | 7.70–125.02 |
| Artists | 14.97 | 10.11–22.80 |
| Albums | 19.42 | 11.67–21.87 |
| Playlist detail | 2.62 | 1.84–15.62 |

## Pending

No live access, push, redeployment or restart. The operator's existing evidence covers 19.3.1g. Verify real devices, bridge latency, audible music, complete visible library, private and peer sidebar controls, policy changes, actual D1 workload, backup, rollback, soak and hosted CI. See the deployment guide and issue ledger.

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
