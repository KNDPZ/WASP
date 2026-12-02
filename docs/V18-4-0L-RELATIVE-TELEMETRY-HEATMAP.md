# WASP v18.4.0l — Relative daily plays heatmap

## Changes
- Across the HIVE daily play calendar now compares each day to the **largest daily confirmed-play count in the selected date range**. The busiest day is always the brightest lime; days with no plays stay dark.
- Four nonzero shade levels use log-scaled relative counts to keep quiet days visible even if a single day is unusually busy. A day's shade can change when a new high is reached, even if that day's own count is unchanged. Recomputed on range/scope changes and each refreshed telemetry result.
- Existing API, caching, filters, tooltip daily totals and music playback are unchanged. No database migration. No extra server queries introduced.
- Updated backend version label to v18.4.0l (fixes earlier stale v18.4.0j version indicator), and cache-busted telemetry-view.js.

## Deployment
Update-only patch is for exact v18.4.0k; full ZIP for compatible older sources. Keep customized ZimaOS Docker Compose, mounts, and persistent volumes; rebuild the running app. The EC2 Nginx reverse proxy requires no changes. Verify telemetry after hard refresh.
