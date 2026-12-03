# WASP v18.5.0b — Eight-Level HIVE Telemetry Heatmap

**Release title:** `WASP v18.5.0b — Eight-Level HIVE Telemetry Heatmap`

A minor visual accuracy improvement to the **Across the HIVE** daily listening calendar. The existing design and compact “Less … More” legend are unchanged; only the number of intensity shades increases.

### What's changed
- Increased the legend from **5 to 9 squares**: black for 0 plays, plus eight progressively brighter green levels.
- Eight nonzero daily-usage bands now represent consecutive **12.5% intervals** relative to the busiest day in the selected range, ending with the brightest peak level.
- Each calendar cell uses the same scale as the nine-box legend.
- Existing hover tooltips and accessible labels continue to show exact daily confirmed-play counts.
- Kept layout, date-range selector, text, grid size, and “Less … More” appearance unchanged. No added per-box descriptions.
- Updated version labels and cache-busting to `18.5.0b`, including the telemetry stylesheet.

### Compatibility and upgrade
- Applies to **exact v18.5.0a** using the update-only ZIP; otherwise use the complete source package.
- No schema migrations or new dependencies.
- No changes to the telemetry API, counted events, peer sync, search, playback, account data, or playlists.
- Back up application data, preserve existing state volumes and environment configuration, rebuild/redeploy, and refresh frontend assets.

### Validation
- JavaScript regression suite, shade-boundary checks, CSS/legend consistency, version checks, and ZIP integrity verified (results in accompanying test report).
- Live production browser testing and live deployment have **not** been performed.

**Release status:** Source archives generated locally. No GitHub push or live deployments.
