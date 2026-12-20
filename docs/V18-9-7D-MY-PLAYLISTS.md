# WASP v18.9.7d — My Playlists Rail & Drag-and-Drop

## What's new

- Clicking **My playlists** opens a persistent side drawer beside the existing WASP navigation without replacing the player or current browsing page.
- Public, private and unfinished Spotify/Deezer playlist imports are visible together. Unfinished imports always appear at the bottom and show their matching/missing-song progress.
- Playlist entries show cover, name, song count, and a Public / Private / Unfinished status. Hovering or focusing a playlist cover reveals a green Play button.
- Clicking a playlist opens a second panel containing its song list. A **Settings** button opens the existing playlist detail page with the cover editor, rename, privacy, duplicate-finding and Spotify/Deezer missing-track recovery features.
- **Import to My Playlists** now opens a dedicated Spotify/Deezer link dialog. It continues using WASP's existing HIVE-aware import and missing-song request workflow.
- **Create Playlist** immediately creates an empty private playlist (named New playlist, or New playlist N if the name already exists). Change name and visibility in playlist settings.
- Added + beside track rows to reuse the normal Add to Playlist dialog, plus drag-and-drop from track tiles, current-player artwork and album artwork into any playlist entry.
- Album drops require explicit confirmation and append validated tracks using WASP's existing atomic batch endpoint. Songs and album files are not copied.
- Responsive mobile overlay and keyboard-friendly controls; drag and drop is intended for pointer devices, while + remains available for touch use.

## Preserved functionality

- Existing playlist covers/settings, public/private toggle, Spotify and Deezer imports, incomplete playlist recovery, peer-track references, reactions, playback queues, playlists and MP3 files remain unchanged.
- Legacy #user/private and #user/public full-page views remain accessible, but the main My playlists navigation opens the drawer instead.
- Existing server endpoints are reused; no required D1 database migration, music rescan or new Docker mount.
- PollenForager integrations and artist-merge behavior are untouched.

## Verification

- Seven new pure-logic and source-contract checks passed for public/private/unfinished sorting, import and creation actions, drop IDs, album confirmations, navigation and versioned assets.
- Full Node test suite: 440 passed; 22 pre-existing failures (462 total). No increase in the known failure count from v18.9.7c.
- JavaScript syntax checks passed. No live browser interaction or production Docker/Cloudflare deployment test was performed.

## Upgrade and rollback

Apply changes-only ZIP to WASP **v18.9.7c** in the GitHub repository root, retaining folders and their paths. Commit, rebuild and redeploy without deleting Docker volumes, D1/R2 state or media mounts. Verify `/api/version` returns `18.9.7d`, clear stale browser caches and test the drawer, Spotify import and settings.

The playlist redesign does not rewrite existing playlist storage. To roll back the UI, restore the previous WASP source commit and redeploy with the same persistent storage.
