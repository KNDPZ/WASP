# WASP v18.7.0c — Recently Listened Performance Hotfix

A focused client-side performance fix for `/#listened` and `/#listened/streaming`. No catalogue, listening telemetry, playlist, audio, duplicate management or recycle data migration.

## Changes

- Builds one source-aware lookup index when the catalogue changes, replacing full-catalogue scans for each of the 50 recent play cards and each of the live stream cards. The index preserves first-match resolution and supports registered peer origin aliases.
- Skips re-rendering the history grid and writing its session cache when the normalized top 50 events are unchanged.
- Paints local history immediately; batches peer responses into one final reconciliation rather than one costly repaint per responding peer. Offline peers keep their last good snapshot; removed peers are pruned.
- Coalesces bursts of local streaming SSE notifications into a single refresh per 350 ms window instead of scheduling overlapping network requests.
- Preserves the 50-history cap, 30 live-track cap, five-second refresh cadence, active listener counts, album cover handling, existing routes and the persistent audio player.

## Deployment

Start from **v18.7.0b with the Recycle Bin origin/bindings hotfix**, back up persistent app data, then merge this update into your Git-managed WASP repository and push to the branch used by Portainer. In **Portainer → Stacks → wasp**, use **Pull and redeploy**, rebuilding the same `wasp-v16` service into the existing `wasp-v16-staging` container name. Keep the existing volume mounts and environment variables; do not remove volumes or use `docker compose down -v`.

After deployment, hard-refresh `https://s1.playy.online/#listened`, test switching to Currently Streaming and back, and watch browser CPU/Network during normal and new-play updates. A visible spinner or slow first render can still reflect a large initial catalogue fetch; the hotfix removes repeated scans after that fetch. Live production CPU/latency has not been measured from this offline source review.

## Verification

`node --test tests/v18_7_0c_listened_performance.test.mjs` covers source-aware index lookups across a 20,000-song synthetic catalogue, unchanged history stability, early local update, peer batching, SSE burst coalescing and preservation of API/caps/cadences. Run the existing WASP test suite as well before production deployment.
