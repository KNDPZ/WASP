# WASP v19 — Roadmap and activation tracker (2026-12-31)

The v19 original roadmap remains in order. Noncritical issues are logged in `docs/releases/v19.3.1h/LOW-PRIORITY-ISSUES.md`, not treated as permission to change milestones.

| Milestone | Scope | Evidence / status |
| --- | --- | --- |
| v19.0.0–v19.1.1b | Performance switches, indexed catalogue/FTS, Fast Home | User-confirmed live on ZimaOS; legacy playback functional and Fast Home quick on local browser. |
| v19.2.0 Stage 1 | Paginated local server playlists and playlist tracks (50) | User-confirmed live; all eight browser checks passed; fallback issues tracked as P2. |
| v19.2.0a Stage 2 | Paginated local Artists and Albums grids (25) | User-confirmed v19.2.0a and 25/25 API pages with browser grids working. |
| **v19.2.0b Stage 3** | Local artist/album track detail previews and 25-at-a-time Recently Added songs | User-reported live API canary PASS (24 artist, 4 album, 25 recent); later browser checks reported passing on v19.2.1. |
| v19.2.x completion | Rich details, soundtrack/artist alias identity parity and full HIVE fallback acceptance | Continue if needed after Stage 3 canary; don't claim missing rich metadata has been made progressive. |
| v19.2.1 | HIVE peer indexing and fast federated search | User reported migration, activation, five bounded searches and browser checks passed. Six shards ready across two peers. Later search showed two indexed peers. Revocation, rollback and soak evidence remains open. |
| v19.3.0 | Revision-aware browser cache, deltas and tombstones | User confirmed live canary, snapshot and delta in Chrome, IndexedDB usage and functional checks. Mosaic hover issue carried to v19.3.1. P95 pending. |
| v19.3.1 | Artwork, Tailscale/AWS bridge and network optimizations | User reported activation and working playlist controls. Optimized sample showed one settings read and no full tracks. Control entered the full path. Timings varied. |
| v19.3.1a | Fast Home resilience hotfix within M4 | User confirmed activation. One slow browser reload reached bounded Home without retry or fallback. Failure recovery and rollback remain open. |
| v19.3.1b | Frontend delivery within M4 | User reported direct and bridge delivery checks passed. One cold sample had 3.562 s bootstrap and no full catalogue. Matched warm/cold P95 and rollback remain open. |

## M4 maintenance · v19.3.1c

Operator evidence from ZimaOS confirms v19.3.1c activation, 4,399 expired files removed, 51.362 GiB reclaimed, 68 GiB free and /DATA at 70%. D1 checks preserved 150,682 tracks, 329 playlists, 10 accounts, 22 user playlists, 3 peers and 3,212 indexed HIVE tracks. The public delivery check passed. All five optimized assets were cached with zero transfer in one browser run and Home was ready at 2.343 s. Two peers were indexed. A three-minute check found zero span export errors. Longer storage trends, peer recovery and rollback are open.

## Remaining work in order

These patch labels are planning targets inside the current milestone. Each candidate still needs its own deployment and acceptance.

| Stage | Scope | Exit evidence |
| --- | --- | --- |
| v19.3.1d · Collections and profile patch 1 | Server, user and eligible HIVE playlists, paged actions, profile navigation | Operator confirmed both origins and the updated bundle. Browser trace showed Home ready at 2.973 s, two bounded profile visits, four collection requests, 70 queued, zero full track or playlist requests, no fallback. Peer scope later returned with two indexed peers on v19.3.1e. Private access, recovery and soak remain open. |
| **v19.3.1e · Artist and album details** | Scoped artist, discography and album data, approved alias grouping, multi-artist releases, existing gallery and metadata UI | Operator confirmed local and bridge artist and album API checks with two indexed peers. Browser artist view used five pages with no full downloads or fallback. Real album playback, gallery parity and repeated 404s remain open. |
| v19.3.1f · Peer access and recovery | Health versus connected state, cooldowns, revoke and restore, stale index invalidation, playback recovery. | Operator verified local and bridge activation, 3 registered, 2 healthy and indexed, 1 unavailable, 25 results. Rich, collections and delivery passed. Live revoke and restore, actual source switching and sustained CPU remain open. |
| v19.3.1g · Hardening | Delist visibility, cross-account cache isolation, residual full downloads, repeated retries, storage growth, version consistency, deployment CI and rollback. | Operator verified local and bridge checks with one indexed peer. Peer scope was empty. Warm Home 1.649 s. Rollback image tagged. Backup and restore unverified. See docs/releases/v19.3.1g. |
| **v19.3.1h · On-Demand Library** | Home without the manual catalogue prompt, local and HIVE browsing, playlist playback by page, diagnostics retained. | Staging candidate only. Verify cold private and peer playback, accessibility of the entire visible catalogue, failure handling and long queues before closing 19.3. |
| M4 acceptance | Compare matched cold and returning sessions on local and bridge, desktop and mobile. Measure first paint, Home ready, requests, transfer and playback. | Record sample sizes, p50/p95, errors, 1 h / 24 h / 7 day storage trend, final smoke and rollback. Decide readiness before opening the new feature backlog. |

## Release safety discipline

Each release includes source implementation status, regression evidence including the 34 inherited test failures, off-by-default switches, live checks (always marked pending until user reports them), current-volume backup/rollback plan and roadmap progress. Never mark source tests as production-verified. Existing Docker mount sources, login/playback, private playlists, delists, HIVE IDs, BioScrapper/PollenForager metadata and the default home slides must not be silently removed.

## 2027-01-01 update

| Release | Status | Evidence and next step |
| --- | --- | --- |
| 19.3.1h | Operator verified | On-demand library passed locally and through the bridge. Incognito Home ready at 2.714 seconds, 29.07 KB API and zero full tracks. Personal playlist reached 70 queued tracks and playback. Radio later triggered compatibility loading. |
| 19.3.1h0 | Staging candidate | Guest advertising, contributor ranking and chronological public playlists. Confirm real provider behavior, login suppression and browsing after deployment. |
| 19.3.1h1 | Deployed baseline | Operator confirmed local and public guest endpoint checks. Signed-in popup report remains logged. |
| 19.3.1h2 | Skipped by request | Fresh-document login candidate excluded from h3. |
| 19.3.1h3 | Ready for staging | Guest notice styling only. Confirm desktop and mobile layout. |
| 19.3.1i | Opt-in staging candidate | On-demand HIVE Radio. Verify on both ZimaOS and the public bridge. |

## 19.3 optimization queue after Radio

1. Accept the Radio canary on both origins. Check cold and warm page loads, guest and member playback, artist, genre, decade, top songs, track radio, playlist saves and offline peers.
2. Migrate Shuffle All and Artist Shuffle without reducing the library to a fixed sample. Audit Surprise Mix and the remaining routes that switch to full mode, including charts, history, requests and playlist editing. Keep queue order, identity and coverage.
3. Recheck artwork errors, relay/backoff and bridge latency. Compare cold and returning client performance and confirm storage stability and rollback before leaving 19.3.
