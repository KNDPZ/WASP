# WASP v18.9.8b — Playlist Save Feedback, Gallery Navigation & Artist Layout

This release is a targeted UI and interaction update to WASP v18.9.8a. It includes the user-supplied loading.gif asset, corrected playlist icons, owner playlist presentation matching public user playlists, and a more accessible gallery and artist track layout.

## What's new

- Replaced platform-dependent playlist toolbar emoji glyphs with consistently centered SVG Settings, Delete and Close icons on both playlist panels.
- Added the supplied loading GIF to the playlist editor. Saving a playlist name, cover, public/private visibility, and deleting a playlist now displays immediate visible in-progress status before the confirmation. Staged song-list changes show the same animation while saving.
- Made `/#userplaylist/<id>` use the same playlist hero, cover scale, title hierarchy, ratings and subtitle treatment as public `/#playlist/<id>` pages. Owner-only Settings, duplicate detection, recovery, undo and track-removal tools remain available; public pages keep their Copy to my playlists control.
- Artist gallery: transparent left and right half-width click targets, both keyboard accessible; either half of the image and surrounding gallery stage navigates in that direction. No solid green side panels or middle divider.
- Added vertical mouse-wheel to horizontal thumbnail scrolling, with a fixed gallery size and smooth image transitions. Respects reduced-motion preferences.
- Corrected artist Popular track-row alignment so title, album, artist, year, genre, duration, Add button and HIVE play counts do not compete for the same width. Added compact responsive columns in discography song lists.
- Bumped WASP release/build/API/sidebar/mobile-bridge and browser asset versions to `18.9.8b`.

## Compatibility / data safety

- **Upgrade baseline: WASP v18.9.8a.** This is a changes-only update; it does not require earlier 18.9.7e.
- No database migration or music rescan.
- No changes to user playlist membership, existing cover data, visibility data, music files, scanner hashes, or playback IDs.
- PollenForager configuration, scraping, and database remain unchanged.
- Keep all Docker volume mounts, music mounts and existing local state intact.

## Validation

- 26 focused tests passed, including the seven new v18.9.8b checks.
- Full Node regression suite: **468 passed, 22 previously known failures** (490 total).
- Headless Chromium geometry checks confirmed six centered toolbar icons, correct click routing on both gallery halves, horizontal thumb-wheel movement, and no overlap between artist Popular rows and the HIVE play-count column at four widths.
- Source syntax, version synchronization and ZIP SHA-256 manifests checked.
- Full interactive application testing against the user's live ZimaOS/Cloudflare deployment remains unverified.

## Deployment

Extract the update ZIP, upload its files to matching paths at `https://github.com/KNDPZ/WASP`, commit, and rebuild/redeploy using the existing workflow. Upload contents, **not** the ZIP as a repository file. No PowerShell is needed. Ensure `public/assets/playlist-loading.gif` is included.

After deployment check `/api/version` reports `18.9.8b`, hard-refresh, test playlist save feedback, verify playlist settings/privacy, and inspect Gallery and Popular at different widths.
