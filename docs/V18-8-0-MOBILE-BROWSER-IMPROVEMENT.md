# WASP v18.8.0 — Mobile Browser Improvement

## New in this release

- Replaced the mobile horizontal main navigation and oversized top branding with a compact sticky header: **three-line menu button (upper left)**, search field beside it, and account/login control at the right.
- The hamburger button opens a **three-column, full-width icon navigation menu**, matching the approved mobile design and reusing existing WASP icon assets. A visible close button, Escape key support, screen-reader expanded state, and navigation auto-close are included.
- Moved the existing WASP branding, version marquee, and configurable admin BBCode sidebar credits to the bottom of the open mobile menu. The site/browser favicon is preserved; the small site favicon appears alongside the menu's bottom brand.
- Artists, playlists (server/peer/public user and owned playlists), artist discography, artist-featured playlists, and mobile home carousels show a denser **three-column card layout** where appropriate. Labels wrap rather than causing horizontal scrolling.
- Three-column tiles preserve playlist artwork and the on-cover Play button; the audio player is not replaced or remounted when opening or closing the menu.
- When the visitor is signed out, Account Settings and My Playlists remain discoverable in the mobile menu; existing server-side authentication still controls access. Desktop account navigation remains unchanged.

## Compatibility

- Uses v18.7.0c source as its base; includes the v18.7.0b Recycle Bin origin/bindings hotfix and the v18.7.0c listening-performance optimizations.
- Frontend layout/nav JS and version/asset references only. No database migration, storage changes, new mounts or new environment variables.
- Desktop layout, admin page design, the fixed music player, peer routing, song requests, HIVE telemetry, artist data and server playlists are not altered by this update.
- The existing Git-managed Portainer `wasp` stack, `wasp-v16` service, `wasp-v16-staging` container and Docker volume mounts stay named exactly as before.

## Upgrade

1. Back up WASP persistent data and your Git-managed deployment configuration.
2. On `KNDPZ/WASP` branch `main`, apply **v18.8.0 update-only** to the complete **v18.7.0c** tree, or replace source files with the full-source ZIP. Do **not** overwrite your server-side `.env` values or delete persisted volumes.
3. Commit and push; in **Portainer → Stacks → wasp**, select **Pull and redeploy** and ensure the existing service is **rebuilt** from the updated Git source.
4. On Android Chrome, refresh or open `https://s1.playy.online`, verify menu/three-column Artist and Playlist pages, search, audio playback and bottom footer; check desktop layout separately.
5. If the old navigation remains visible, hard-refresh the browser to invalidate cached HTML/CSS/JS (all public asset versions are bumped to `18.8.0`).

## Testing

- Run `node --test tests/*.test.mjs` (automated regressions).
- Run `python scripts/smoke-v18-8-mobile.py` in an environment with Python Playwright and Chromium, for offline visual layout checks at 360px, 393px, 760px and 761px. No server credentials or external music requests are used. The script creates two temporary browser screenshots in the operating system’s temporary directory (or the `WASP_SMOKE_OUT` directory if set).
- This release has **not** been remotely deployed or tested against the user's live ZimaOS instance; actual artwork and mobile network performance depend on the production instance.
