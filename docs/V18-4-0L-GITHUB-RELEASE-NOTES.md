# WASP v18.4.0l — Adaptive HIVE Telemetry Heatmap

## Summary
- The busiest day in the selected heatmap period always receives the brightest lime shade.
- Every other day is scaled relative to the highest daily confirmed play count in the chosen period, with log scaling for visibility when one day is a large outlier. Zero-count days remain nearly black.
- Recalculates when the date range, Entire HIVE/This server scope, or fetched daily telemetry data changes. A day can become darker if another day becomes the new busiest day.
- No change to the API, caching, telemetry aggregation, database schema or player.
- Fixes the backend version label being stuck at v18.4.0j. The current backend identifies as v18.4.0l.
- Forces telemetry-view.js refresh by bumping its asset version.

## Tests
- `npm test`: 273/273 passed (includes 4 new adaptive heatmap tests).
- `node --check` on relevant JavaScript files passed.
- This package was not tested on the live ZimaOS Docker instance or EC2 bridge.

## Deployment
- Update-only ZIP: apply only over exact v18.4.0k source.
- Full source: complete application source (for compatible installs), but PRESERVE your existing customized `docker-compose.yml`, persistent volumes, SSD/music bind mounts, credentials and config paths.
- Rebuild/redeploy the running WASP container. A browser refresh alone will not update backend version metadata.
- No EC2 Nginx proxy changes needed.
