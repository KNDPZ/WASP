# WASP v18.8.0a — Mobile Browser Refinement

## Added and improved

- Home link and the supplied Home icon as the first mobile hamburger menu item.
- Signed-out visitors no longer see My playlists or Account settings in mobile navigation; account entries appear after sign-in.
- Three-column layouts for Recently added, Recently listened, full Currently Streaming, Most hearted and Most starred on mobile.
- `/#listened` mobile preview now shows at most three streaming-song cards, with a separate View all link when applicable.
- Single-tap mobile full-window Up next and Lyrics panels (second tap closes).
- Vertical volume slider above the mobile speaker icon.
- Unobstructed mobile song title with existing long-title scrolling, and a swipe/tap two-line tray for Heart and Star controls.

## Unchanged

- Desktop navigation/player and original desktop lyrics and mute behavior.
- Play counts, queue state, peer streaming, account API, admin controls, MP3 data, Recycle Bin and Docker/Portainer configuration.
- No database migrations or added environment variables.

## Upgrade

Apply the **update-only patch to v18.8.0**, or deploy the full source to the existing Git-managed WASP deployment. Rebuild the image from GitHub in Portainer; do not delete volumes or replace local environment values. Refresh Android Chrome so the v18.8.0a frontend assets load.

## Testing and caveats

- Automated source/regression checks and offline Chromium visual/interaction smoke tests are bundled.
- The browser smoke uses synthetic content and source event handlers; **not tested against the live ZimaOS installation, music catalogue or peer network**.
