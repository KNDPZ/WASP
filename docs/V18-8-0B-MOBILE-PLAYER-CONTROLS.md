# WASP v18.8.0b — Mobile Player Controls Refinement

## Summary

Mobile-browser-only player layout refinement, based on the accepted reference images. Desktop webapp behavior and styling remain unchanged above 760px.

## What changed (mobile only)

- **Compact track header:** current cover art, bold song title and clickable artist are aligned on a single row. Track title gains the remaining horizontal space and retains its existing overflow-aware scrolling animation. Volume button is located at the right of that row.
- **Exactly six primary controls:** Shuffle, Previous, Play/Pause, Next, Lyrics, Up Next, in that order. Seek/timing control stays underneath.
- **Two-bar pull handle:** opens and closes the floating tray that now contains Hearts, five-star rating, Repeat and Add current song to playlist. Swipe up/down on the handle continues to work. Like/Dislike controls are not shown in the simplified mobile tray, but are retained on desktop.
- **Existing functional controls reused:** Repeat and Add to Playlist are moved into the mobile reaction tray, then restored to their original desktop locations automatically at wider browser widths. No duplicate action handlers, IDs, or parallel audio players.
- **Lyrics and Up Next:** redundant mobile title/close header removed. Each full-window panel opens/closes with one press of its existing player icon; opening either also closes floating reaction/volume popups. Desktop retains its normal panels and existing close icons.
- **Volume:** the mobile speaker button opens a vertical volume slider above itself, and the SVG icon switches to mute if volume is zero or audio is muted. Desktop button still toggles mute as before.

## Compatibility and scope

- **Patch base:** WASP **v18.8.0a** only. If using an older release, upgrade to v18.8.0a first or use the full-source bundle after reviewing deployment changes.
- **Mobile breakpoint:** `max-width: 760px`; screen widths **761px and up** preserve desktop arrangement and controls.
- No changed audio routing, network/peer, user/login, storage, scanner, recycle bin, backend API, or database structure.
- No new environment variables or database migrations.
- The Portainer stack `wasp`, Compose service `wasp-v16`, and container `wasp-v16-staging` remain unchanged. Preserve your configured music and Recycle Bin bind mounts when redeploying.
- Keep existing user-facing lyrics/queue content; only mobile header UI is hidden, with the persistent player remaining visible.

## Upgrade and quick checks

1. Upload the update-only files to the GitHub `KNDPZ/WASP` repository `main` on top of v18.8.0a (or use the full source). Commit and push the changes.
2. In Portainer > Stacks > wasp, pull the latest Git revision, rebuild the image, and redeploy without resetting existing stack environment variables or volumes.
3. Hard-refresh `https://s1.playy.online` in Android Chrome. On a 360–393px viewport, verify title/artist/volume row, six playback controls, seek bar, and the two-bar drawer.
4. Play a song with a long title to verify bold scrolling and clickable artist, and adjust volume to zero for the mute icon.
5. Press Lyrics and Up Next to open/close each full-page view. Ensure the drawer does not obscure the panels.
6. On desktop (>760px), verify Repeat/Add to Playlist and Heart/Stars remain in their former locations and the desktop mute button still toggles mute.

## Verification

- Node syntax check for `public/app.js`.
- Source regression suite: see release test report.
- Isolated Chromium checks of the actual player HTML/CSS/handler code at 360, 393, 760, 761 and 1080 pixels. These are frontend smoke tests, **not live playback or a deployment test**.
