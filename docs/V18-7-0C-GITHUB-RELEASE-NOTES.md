# WASP v18.7.0c — Recently Listened Performance Hotfix

## Fixed
- Reduced browser freezing and scrolling lag on **Recently Listened** (`/#listened`) by replacing repeated full HIVE catalogue scans with an indexed lookup.
- Stopped unnecessary recreation of 50 song cards and cover images when the timeline is unchanged.
- Batched peer listening-history updates while keeping the local server's history responsive.
- Debounced simultaneous SSE streaming notifications to avoid overlapping refresh requests.

## Compatibility
- No backend schema changes, music moves, playlist deletion or changes to Recycle Bin/duplicate management.
- Retains 50 recent plays, 30 currently streaming tracks, listener totals and 5-second polling fallback.
- Works with existing Git-managed Portainer deployment; no changes to Docker service/container names, mounts or environment variables.

## Upgrade
- Apply after the **v18.7.0b Recycle Bin origin/bindings hotfix**; pull and rebuild through Portainer.
- Hard-refresh the browser so the new app.js and `listening-index.mjs` load.
- Keep existing Docker volumes; do not run `docker compose down -v`.

## Testing
- Included focused performance and regression tests; see test report for results.
- The live server and browser have not been remotely benchmarked or redeployed by this package.
