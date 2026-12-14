# GitHub Release title

WASP v18.9.2a — Emergency Scanner Startup & RAM Stability Hotfix

# GitHub Release description

## Fixes
- Prevents automatic scanning of every music root on each Docker gateway startup and at the default five-minute interval. Auto-scan is **opt-in** with `WASP_MUSIC_AUTO_SCAN=1`; default is paused/manual-only.
- Preserves immediate playback of valid cached tracks after restart.
- Prevents artwork extracted during folder indexing from accumulating in the gateway's in-memory cache.
- Adds bounded on-demand embedded artwork caching (default 128 MiB; `WASP_COVER_CACHE_MB=16`–`256`).
- Preserves manual Admin → Music Folders → Refresh behavior. Also pauses background polling for queued SHA-256 jobs in manual-only mode.

## Compatibility
- **Patch base:** WASP v18.9.2 only. Installer validates patch applicability and refuses mismatched source files.
- **Docker gateway:** rebuild/redeploy `wasp-v16:staging`. No D1 schema changes, no media movement, no additional mount points, no playlist/track ID migration.
- Existing `/app/.wrangler/state/folder-index-v183.json` and all database volumes remain unchanged.
- Webapp UI version badge remains `v18.9.2` because this is a backend-only hotfix.

## Limitations
- With automatic scanning paused, newly added and previously uncached music will not appear until a manual Refresh or until auto scanning is deliberately enabled.
- This hotfix does not implement resumable per-file checkpoints. A manual full scan can still consume CPU and I/O, so verify RAM headroom before invoking it.
- Queued SHA-256 job polling is paused by default; an explicitly triggered scan or folder-registration workflow can still initiate work.

## Validation
- JavaScript syntax check: passed.
- 3 focused offline tests: passed (startup scheduling, LRU cache budget/eviction, cover bytes not retained while indexing).
- Live ZimaOS/Portainer integration: not tested here; deploy and observe logs before enabling auto scanning.
