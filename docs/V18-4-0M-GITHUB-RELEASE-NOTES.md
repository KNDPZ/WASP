# WASP v18.4.0m — Telemetry Quartile Shades

## Summary
- Adjusted the HIVE telemetry heatmap to use all legend shades consistently.
- Zero-play days remain the darkest shade.
- Nonzero days are mapped into four quartile bands relative to the highest confirmed daily play count in the selected range: 1-25%, 26-50%, 51-75%, and 76-100%.
- This makes color differences clearer as usage grows over time while preserving a stable, understandable legend.
- Kept the current layout, range selector, caching, and telemetry API unchanged.

## Tests
- Added coverage for quartile-based shade boundaries and legend text.
- JavaScript syntax checks passed.
- Package is intended as a minor frontend telemetry refinement with no database migration.
