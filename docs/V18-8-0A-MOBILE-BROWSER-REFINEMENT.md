# WASP v18.8.0a — Mobile Browser Refinement

An incremental mobile-only refinement to v18.8.0. It reuses the persistent player, existing HIVE API, navigation routes, and established artwork and reaction behaviors.

## Improvements

- Adds **Home** as the first icon in the mobile hamburger menu. The icon was provided by the user; its route is `/#home`. The desktop sidebar stays unchanged.
- Hides **My playlists** and **Account settings** from the mobile hamburger menu until `/api/me` indicates an authenticated account. The menu updates when the sign-in status changes, preserving the existing authentication rules.
- Uses **three-column grids** on mobile for Recently added, Recently listened, full Currently streaming, and Most hearted / Most starred ranking cards (the ranking views render inside the separate telemetry iframe). Existing artist, album and playlist grids retain their v18.8.0 layout.
- Limits the `/#listened` mobile Currently Streaming preview to **three actual active-song cards**. If more exist, a standalone link leads to `/#listened/streaming` without consuming a card slot. The full page still includes the backend's normal 30-song cap and has three columns.
- Gives **Up next** and **Lyrics** full-width views above the persistent player, with one click to open and another click to close on mobile. Opening one closes the other. Existing desktop side/full/close lyrics cycle remains intact.
- Tapping the mobile speaker icon opens/closes a **vertical volume slider above the icon**, while the desktop speaker retains its existing mute/unmute behavior. Dragging the slider changes the actual audio volume as before.
- Makes the track title span the available mobile player width; the existing overflow-driven horizontal title animation remains in use. Heart and star controls move into a mobile-only pop-up tray accessed using a **two-white-line pull handle**, tapped to toggle or swiped up/down. Desktop inline reactions remain unchanged.

## Compatibility

- **Source base:** WASP v18.8.0. Apply the update-only patch to that exact base, or use the complete v18.8.0a full source.
- Does not alter audio source resolution, peer/proxy logic, login API, telemetry data, databases, Docker Compose, admin panel behavior, music/recycle mounts or any stored content.
- Uses the existing `wasp` Stack, `wasp-v16` Compose service, and `wasp-v16-staging` container.
- Keeps the HTML player and `<audio>` element mounted as before.
- No database migration and no new environment variables.

## How to test

1. Refresh WASP in Android Chrome; open the mobile menu while signed out, and ensure Home is first while the two account-only tabs are absent. Sign in and confirm those tabs appear.
2. Inspect `/#recent`, `/#listened`, `/#listened/streaming`, `/#hearts`, and `/#stars` for three card columns. The `/#listened` mobile preview should show at most three streaming tracks and a separate View all link if there are more.
3. Tap Up next twice (open, close); tap Lyrics twice (open full view, close); verify neither view stops the music.
4. Tap speaker, adjust the vertical volume, close it. Tap the two-white-line player handle; Heart and Stars should show above the player. Swipe the handle upward and downward to control it.
5. Play a song with a long title and check that the title is visible and moves instead of being displaced by reactions. Check desktop width above 760px for unchanged layouts.

**Caution:** The offline Chromium checks use the application stylesheet and selected real event handlers, with synthetic content; they are not a production playback or live-peer integration test. No update has been pushed to GitHub or deployed to ZimaOS.
