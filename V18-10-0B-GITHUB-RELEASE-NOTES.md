# WASP v18.10.0b — Browser Startup Syntax Repair

## Fixed

- Corrected a missing closing parenthesis in `public/app.js` within the Publish WASP links panel (`insertAdjacentHTML` near original line 4386).
- The malformed expression caused the browser to report `Uncaught SyntaxError: missing ) after argument list`, preventing the entire application JavaScript module from loading and leaving the "Songs, artists and playlists" startup screen stuck.
- Updated all main build, admin/sidebar, mobile bridge and browser asset version identifiers to v18.10.0b to bypass previously cached JavaScript.
- Added a narrow regression test for the previously malformed renderer.

## Compatibility

Upgrade from v18.10.0a. No database migration, music rescan, cache purge, playlist rewrite or persistent-volume change is required. Profile features and PollenForager integration are unchanged.

## Validation

- Confirmed the original v18.10.0a source fails Chromium JavaScript parsing and the corrected source passes Chromium parsing.
- Node syntax check and focused release regression checks pass.
- This is a source validation, not a live server or login test.

## Deployment

Upload the extracted changes-only files over the same paths in the existing GitHub repository, commit, rebuild and redeploy. Keep existing Docker volumes and music mounts. Hard-refresh the browser, confirm `/api/version` reads `18.10.0b`, and verify the player loads.
