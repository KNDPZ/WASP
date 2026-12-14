# WASP v18.9.4a — 12-Month Artist Listening Trend

## What's new
- Displays a compact, transparent **Recent Listening Trend** graph directly below each artist's available-song and release counts and above Biography / Lineup / Similar Artists.
- Includes **12 month divisions and all twelve month labels**, with a soft red listening line, subtle red area shadow, and lightly translucent alternating month backgrounds.
- Computes its data from the **existing deduplicated HIVE confirmed-play ledger** (`telemetry_events`), not guessed popularity figures or scraped Last.fm data.
- Queries only one artist and the most recent 12 calendar months, groups by day in SQLite, and caches the 12-month answer for one hour. No polling and no work on non-artist pages.
- Responsive layout keeps the 12 month labels intact on phones using horizontal scrolling instead of hiding labels.
- An artist with no confirmed plays displays an empty-state baseline, not fabricated numbers.

## Integration required
The upload supplies `src/artist-listening-trend.js` and the frontend, but it **does not overwrite the large existing `src/telemetry.js` or `src/index.js`**. Apply the two edits in `GITHUB-EDITS.md` to connect the endpoint and synchronize the installed-version API.

## Compatibility
- Based on the v18.9.4 artist-page DOM and the v17+ HIVE telemetry schema.
- No audio, scanner, mount, playlist, hash, or database migration.
- No external telemetry API, SDK, API key, or third-party chart library.
- Existing HIVE data may not cover a full year if telemetry was enabled later.

## Verification
- 5 focused Node tests passed.
- All new modules passed Node syntax checks.
- Docker + D1 integration and the live WASP artist page have not been tested here.
