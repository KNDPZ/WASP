# WASP v18.8.0e — Quick Facts Telemetry Date Filters

**Release title:** `WASP v18.8.0e — Independent Quick Facts Telemetry Filters`

## What's new

- Added **Week, Month, Year, and All time** controls to the **Quick facts** panel beside Music fingerprint.
- Longest recorded streak, most active day, busiest listening hour, and active days now update for the Quick facts panel's selected date range.
- Quick facts operates independently of Music fingerprint and other per-panel selectors; changing the dashboard's global range retains its existing reset semantics.
- Retained WASP theme colors, mobile responsiveness, existing listening-data source, and uninterrupted music playback.

## Compatibility

- Release: **v18.8.0e**, following **v18.8.0d** (Inline Albums & Track Radio).
- Webapp-only telemetry presentation change; **no D1 migration, no R2 changes, no media reindexing, and no reset of telemetry history**.
- Preserve existing Cloudflare bindings, Docker volumes, music mounts, secrets, and server settings during deployment.
- The original update was prepared from a v18.8.0d source baseline. Merge into later source changes; never replace newer production files with the older full-source archive.

## Checks

The original feature implementation passed the dedicated Chromium Quick facts range test, the existing independent-range browser test, the telemetry chart test and eight backend telemetry regression tests. A production deployment was not performed during packaging.

**Combined update:** the Quick Facts UI and v18.8.0e README, feature guide and release notes ship together. The telemetry asset URL is refreshed to v18.8.0e. No other application-version metadata is overwritten.
