# WASP v18.4.0m — Telemetry quartile shades

## Changes
- Updated the HIVE telemetry calendar to use five visible shade states exactly as shown in the legend.
- Level 0 = 0 plays.
- Level 1 = 1-25% of the busiest day in the selected range.
- Level 2 = 26-50%.
- Level 3 = 51-75%.
- Level 4 = 76-100% (the busiest day).
- The legend description now explains that the darkest cell is zero and brighter cells are relative to the busiest day in the visible range.
- Preserved the existing heatmap layout, range selector, telemetry API, and caching behavior.

## Deployment
Update-only patch applies over exact v18.4.0l source. Keep your customized Docker Compose, mounts, and persistent volumes. Rebuild/redeploy the running WASP container after applying the patch. No EC2 Nginx changes are required.
