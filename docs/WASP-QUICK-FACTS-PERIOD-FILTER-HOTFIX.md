# WASP HIVE Telemetry — Quick Facts independent date-range controls

## Requested change
Add **Week / Month / Year / All time** controls to the Quick facts panel beside **Music fingerprint** in the `/#top/telemetry` HIVE dashboard.

The four values now follow the Quick facts panel's own selected period:

- Longest recorded streak
- Most active day (with play count)
- Busiest listening hour (with play count)
- Active days in selected period

The new controls reuse existing WASP CSS, API responses and per-card period handling. Changing this panel does not affect the Music fingerprint, the other charts, the global period selection or the mounted music player. The global period controls intentionally reset independently chosen panel ranges, matching existing behavior.

## Files changed
- `public/telemetry-view.js` — new `facts` card, independent fetch/update, reusable `quickFacts` renderer.
- `public/telemetry.css` — compact selector spacing using existing theme variables.
- `public/telemetry.html` — static CSS/JS cache-busting query update.
- `tests/ui_v18_0_3_ranges.py` — chart count now ten (not nine).
- `tests/ui_v18_8_quick_facts_period.py` — independent panel range, updated data, responsive layout and global reset.

## Deploy
This package is built from the **WASP web v18.8.0d full-source baseline** supplied in a previous session. Apply the update-only files to that exact baseline or review/diff against any newer source. Do **not** replace an unrelated newer checkout with the full-source ZIP. No migrations, secrets, Wrangler config, source music, or databases change.

If working in a matching Git checkout on Windows PowerShell:

```powershell
cd 'D:\Project\WASP\WASP-repo'  # Replace with your actual WASP web Git checkout
# Extract update-only ZIP over this checkout, preserving paths.
git diff -- public/telemetry-view.js public/telemetry.css public/telemetry.html
python tests/ui_v18_8_quick_facts_period.py
python tests/ui_v18_0_3_ranges.py
git add public/telemetry-view.js public/telemetry.css public/telemetry.html tests/ui_v18_0_3_ranges.py tests/ui_v18_8_quick_facts_period.py docs/WASP-QUICK-FACTS-PERIOD-FILTER-HOTFIX.md
git commit -m 'feat(web): add independent quick facts telemetry date filters'
git push origin main
```

If your current checkout has changed beyond v18.8.0d, **merge the three web-file changes** instead of overwriting them with older versions. Inspect the diff before committing. Deploy with your existing Worker/Docker process and force-refresh the telemetry page if necessary. The README and release-version markers are unchanged by this focused hotfix.

## Testing performed
- `node --check public/telemetry-view.js`: passed.
- `python tests/ui_v18_8_quick_facts_period.py`: passed in Chromium, including all four periods and independent/global selections.
- `python tests/ui_v18_0_3_ranges.py`: passed.
- `python tests/ui_v17_telemetry_chart.py`: passed.
- `node --test tests/v18_0_3_metadata_telemetry.test.mjs`: 8 of 8 passed.

No real Cloudflare, AWS or ZimaOS deployment was performed. No live production telemetry was queried.

## Copy-ready release notes
**Release title:** WASP Web — Independent Quick Facts Telemetry Filters

**Description:** Adds Week, Month, Year and All time controls to the Quick facts panel beside Music fingerprint. Longest recorded streak, most active day, busiest listening hour and active days now recalculate independently from the existing HIVE telemetry API, without changing Music fingerprint, music playback or other charts. Follows the existing WASP theme. No database migration, backend change or playback interruption. Tested in Chromium and with telemetry backend regression checks. Deploy only on a compatible v18.8.0d source baseline, or merge into newer source.
