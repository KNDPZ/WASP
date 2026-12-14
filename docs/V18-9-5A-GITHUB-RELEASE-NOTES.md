# WASP v18.9.5a — Readable Marque & Automatic Build-Version Sync

A focused follow-up to the v18.9.5 Featured Slides Marque release.

## Changes

- Replaces the marquee's fixed 60-second animation cycle with a measured distance-and-speed animation. Long messages no longer race across the screen just because they contain more characters.
- Adds a Speed slider next to Text color under Admin → General Settings → Featured Slides → Marque. Choose 20–120 pixels per second; default is a readable 55 px/s.
- Saves and restores the chosen speed using the existing Featured Slides settings storage. Previously saved marque settings automatically receive the new default speed; their text, colors, position, and enabled state are preserved.
- Keeps the two-position Top/Bottom placement, Poppins SemiBold font, default yellow/black colors, slide content, and reduced-motion support.
- Introduces a build-time version synchronization script. The Docker/Worker build now sets the installed version API (`/api/version` and admin version), browser sidebar label, and frontend cache query keys from release metadata instead of relying on separate manual Worker edits.
- Updates the static browser version label to **v18.9.5a — Featured Slides Marque Speed & Version Sync**.

## Compatibility

- Based on WASP v18.9.5 and its existing Featured Slides settings metadata.
- No database migration; no changes to music folders, scanner policies, `WASP_MUSIC_AUTO_SCAN`, playback, users, playlists, HIVE telemetry, or SHA-256 recovery.
- Existing installed marque settings remain valid.
- Docker build/redeployment required. A container restart by itself does not rebuild source.

## Verification

- 11 focused Node.js tests passed.
- Two-stage version-build simulation passed against a copied v18.9.2 source baseline and v18.9.5 HTML entry pages.
- JavaScript syntax checks passed and ZIP integrity checked.
- Live WASP/ZimaOS integration and interactive Chromium checks remain unverified.

## Deployment caveat

The update includes `Dockerfile` and `package.json` to automate version generation, while preserving the existing public/index.html, public/admin.html, and src/index.js files in the repository. The version-sync script updates the deployed copies during Docker build. Review the Dockerfile diff for unrelated changes. Never overwrite Docker volumes or scanner configuration.
