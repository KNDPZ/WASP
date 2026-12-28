# WASP v19 — Roadmap and activation tracker (2026-12-29)

The v19 original roadmap remains in order. Noncritical issues are logged in `docs/releases/v19.3.1b/LOW-PRIORITY-ISSUES.md`, not treated as permission to change milestones.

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
| v19.3.1b | Frontend delivery within M4 | Default off. Local fixture and regression evidence only. Matched cold and warm bridge tests, resource checks and rollback required before M4 closure. |

## Release safety discipline

Each release includes source implementation status, regression evidence including the 34 inherited test failures, off-by-default switches, live checks (always marked pending until user reports them), current-volume backup/rollback plan and roadmap progress. Never mark source tests as production-verified. Existing Docker mount sources, login/playback, private playlists, delists, HIVE IDs, BioScrapper/PollenForager metadata and the default home slides must not be silently removed.
