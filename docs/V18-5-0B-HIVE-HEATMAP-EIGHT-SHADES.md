# WASP v18.5.0b — Eight-Level HIVE Heatmap Intensity

**Release family:** WASP v18.5 — Search Performance Optimization.  
**Base version:** exact v18.5.0a.

## What's changed
- Keeps the existing **Across the HIVE** panel, calendar geometry, “Less … More” footer, tooltip play counts, date ranges, and typography unchanged.
- Expands the current five-swatch legend (zero + four active shades) to **nine swatches** (zero + eight active shades).
- Zero confirmed plays retain the dark/black swatch.
- Each nonzero shade covers exactly **12.5% of the maximum confirmed daily plays** in the selected calendar range. Boundaries are `(0,12.5%]`, `(12.5%,25%]`, `(25%,37.5%]`, `(37.5%,50%]`, `(50%,62.5%]`, `(62.5%,75%]`, `(75%,87.5%]`, `(87.5%,100%]`.
- The busiest day always displays the brightest lime shade; an empty range remains black. The heatmap and legend share the same nine CSS classes.
- Preserves the concise legend with **no additional per-swatch labels or explanatory panels**.
- Cache-busts `telemetry.css` and `telemetry-view.js` so browsers receive the updated palette and logic.
- Updates app and admin version, sidebar release marquee, and release documentation to v18.5.0b.

## Interpreting the color
Each cell's tooltip/accessible label still reports the **exact confirmed play count**. Colors are relative intensity bands, not absolute listener counts. Existing telemetry counting and server-side data aggregation are unchanged. A day with 1 play can be brightest if it is also the busiest day in the selected range.

## Compatibility
- Minor presentation and client-side classification update based on **exact v18.5.0a**.
- No database migration, network protocol change, server metrics adjustment, new packages, or changes to search, playlists, peer federation, or music playback.
- Use the update-only archive on exact v18.5.0a, or build from full-source archive. Preserve all volumes, credentials, account state, peer data and music files. Rebuild/redeploy and refresh assets.
- No live GitHub or server deployment performed.
