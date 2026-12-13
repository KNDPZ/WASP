# WASP v18.8.0e — Independent Quick Facts Telemetry Date Filters

## Overview

WASP v18.8.0e adds **Week / Month / Year / All time** controls to the **Quick facts** panel beside **Music fingerprint** in the HIVE listening telemetry dashboard (`/#top/telemetry`). This release extends the existing telemetry display rather than introducing a new telemetry collector.

## What changes

The new selector independently refreshes the following facts for its selected period:

- **Longest recorded streak**
- **Most active day**, including its play count
- **Busiest listening hour**, including its play count
- **Active days in selected period**

Quick facts has its own selected range, so using it does **not** change Music fingerprint or any other chart. The existing dashboard-wide period control can still reset individual panel selections, consistent with the dashboard's established behavior.

The four buttons inherit WASP's existing responsive dark/light styling and selected-button accent. The data comes from the existing HIVE telemetry API; values reflect records available to the current instance, not unrecorded listening.

## Files and compatibility

- `public/telemetry-view.js` — registers the Quick facts panel as an independently period-filtered panel, renders its statistics and refreshes them when its selection changes.
- `public/telemetry.css` — selector alignment and spacing, using existing theme variables.
- `public/telemetry.html` — telemetry asset cache-busting for the UI change.
- `tests/ui_v18_8_quick_facts_period.py` — browser coverage for independent ranges and dashboard-wide reset.
- `tests/ui_v18_0_3_ranges.py` — updates the expected independently ranged panel count.

**No database migration, new service, playback reset, change to music files, or telemetry-history deletion is required.** Existing accounts, tracks, playlists, HIVE peer settings, and stored telemetry remain unchanged by these frontend changes.

## Upgrade notes

This feature is the **v18.8.0e release**. The original implementation patch was developed against a **v18.8.0d source snapshot**, so users with a newer checkout must merge the small telemetry UI changes rather than replacing their repository with that older full-source snapshot. The combined update package includes **both the Quick Facts UI changes and the v18.8.0e documentation**, so neither patch needs to be applied separately. It updates the telemetry asset URLs to `v18.8.0e` but does not overwrite the app’s overall version identity, package metadata, or unrelated runtime files.

After applying the combined patch, run `node scripts/build-docs.mjs` from your current WASP web checkout to regenerate the in-app admin documentation bundle if needed; the package intentionally does not overwrite the generated bundle with an older one. Review Git changes before pushing to main/test deployments.

## Verification

1. Open `/#top/telemetry` and locate Music fingerprint and Quick facts.
2. Select Week, Month, Year, then All time under Quick facts. Confirm its four statistics update for each range.
3. Confirm Music fingerprint retains its own selection when Quick facts changes.
4. Change the main dashboard range. Confirm individual panels follow the dashboard's reset behavior.
5. Verify mobile width and dark/light theme styling, with uninterrupted music playback.

The Quick Facts code update was checked with Chromium range tests and telemetry backend regression tests. **This combined package is not a live production deployment or physical playback test.**
