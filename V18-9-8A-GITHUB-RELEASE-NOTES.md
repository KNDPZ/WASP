# WASP v18.9.8a — Playlist Song List Click Hotfix

## Fixed

- Clicking a playlist card now reliably opens its floating song list. In v18.9.8 the selection handler repainted the clicked card before event bubbling completed. The document-level outside-click handler then evaluated `event.target.closest()` against the **detached** card and immediately closed the song list.
- Outside-click detection now uses the click's original `event.composedPath()` to recognize clicks originating within either playlist panel, including elements replaced during rendering.
- Clicking outside still closes the song list first, then the My Playlists panel on the following outside click.
- Keyboard selection, Play-on-hover, Settings/Delete/Close, song/album drops and reordering remain available.

## Compatibility

- **Hotfix baseline: WASP v18.9.8.** You do not need v18.9.7e separately.
- Browser module and stylesheet URLs are cache-busted to `18.9.8a`.
- No database schema migration, music rescan, playlist rewrite, or PollenForager update.
- Music mounts, volumes, playlists, track IDs, reactions and playback remain unchanged.

## Testing

- Focused hotfix tests validate detached-card event paths, genuine outside clicks, browser fallback behavior, and version synchronization.
- Headless Chromium functional interaction: playlist click opens and keeps the songs panel visible; two-stage outside clicks close the panels in order.
- Full regression: **461 passed / 22 previously known failures (483 total)**. The 22 failures are pre-existing legacy tests (mostly pinned to older version labels or unrelated historical behavior).
- Clean package extraction, source syntax, and SHA-256 file manifest verified.
- Live ZimaOS/Portainer deployment remains unverified.

## GitHub deployment (no PowerShell)

1. Use the **changes-only ZIP** only when the existing repository contains v18.9.8.
2. Extract the ZIP and upload the *contents* to the matching GitHub repository paths (`public/`, `src/`, `tests/`, root). Do not upload the ZIP itself or flatten directories.
3. Commit to the selected branch; rebuild/redeploy the actual WASP image/container using your existing deployment pipeline.
4. **Keep all persistent Docker volumes and mounted music directories**; do not prune volumes, reset D1/R2 or rescan music.
5. Verify `/api/version` reports `18.9.8a` and hard-refresh the browser, then test clicking the playlist name or cover area outside the green Play button. The green Play button itself still starts playback.
