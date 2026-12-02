# WASP v18.4.0k — Playlist Pagination & Recently Added Progressive Loading

## Changes
- `/#playlists` Server, Peer, and Users subtabs: render 50 matching playlist cards per page, with Previous/Next navigation and current page/item range. Search results are paginated after filtering. Playlist detail and playback remain unchanged.
- `/#recent` Songs, Artists, Albums, Playlists: show up to the newest 100 matching entries in each subtab. Initially render 20 and append 20 more as the viewer scrolls near the bottom or clicks Load more. Existing artist behavior on `/#artists` stays 48 per batch.
- Old browse observers are disconnected when navigating so pending scroll callbacks cannot repaint other tabs.
- The fixed player in `index.html` is never remounted. The `/#recent` song queue continues to contain the 100 eligible tracks, including not-yet-rendered cards.

## Scope and performance
- This update limits browser DOM rendering, card markup and image requests; it does **not** introduce server-side pagination for the underlying `/api/tracks` or playlists data payloads. A separate API-level update would be required to reduce initial catalogue transfer and parsing costs on very large libraries.
- No database migration or Docker volume changes. Keep your customized ZimaOS/Portainer Compose files and host mounts. The sample full-source Compose is not a replacement for your live Compose.

## Validation
- `node --check public/app.js`: passed.
- `node --test tests/*.test.mjs`: 269 passed, 0 failed (legacy test expectations updated for currently deployed source versions and recent albums harness adapted to incremental renderer).
- Not deployed to user's live ZimaOS or AWS bridge; no live-browser scrolling/streaming integration test performed.
