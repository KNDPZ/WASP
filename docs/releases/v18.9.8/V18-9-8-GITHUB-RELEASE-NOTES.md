# WASP v18.9.8 — Playlist Rail & Floating Song List

This update replaces the v18.9.7d playlist rail controls with a revised two-panel experience and **includes all v18.9.7e playlist-ordering work**. Users should upgrade directly from v18.9.7d; v18.9.7e is **not** required.

## Improvements

- My Playlists slides in and shifts the desktop main page to the right. Its song panel floats over the page and does not shift it further.
- The playlist panel and the floating song list each have Settings, Delete and Close actions.
- Playlist Settings navigates to the established My Playlists and Spotify/Deezer recreation page (`/#user/private`); the redundant Import button and modal were removed.
- Song-list Settings opens the selected playlist's detail/settings page.
- Playlist Delete toggles a red trash action on hover, with confirmation before deleting the playlist.
- Song-list Delete toggles red trash controls on hover in place of Play, removing only a song's membership in that playlist; clicking Delete again turns it off.
- Supports removing local and HIVE-peer songs using an owner-scoped API without deleting source files, catalogue records or other playlists.
- Adding a track or a confirmed album drop to a playlist does **not** open its song list automatically.
- Retains playlist cover hover Play controls above uploaded images and album mosaics.
- Includes slide-in/slide-out motion, staged outside-click closing and Escape behavior.
- Includes persistent mouse/keyboard drag reordering of playlists and songs, keeping unfinished imports last.
- Synchronizes visible, web, admin and mobile bridge version metadata to v18.9.8.

## Safety and compatibility

- Upgrade baseline: **WASP v18.9.7d**, not v18.9.7e.
- No database schema migration or full rescan required.
- Existing music files, track IDs, playlists, settings, reactions, peers, PollenForager mappings and persistent Worker state are retained.
- User-owned playlist deletion removes only that playlist, its membership and cover. Song removal affects only the selected playlist.
- All existing player and metadata fallback flows remain in place.

## Testing

- Focused new playlist controls and inherited reorder tests passed.
- Full Node regression suite: **456 passed / 22 known baseline failures (478 total)**. Eight new v18.9.8 checks and all inherited playlist-ordering checks passed. Static Chromium layout metrics confirmed the desktop rail/main geometry; full live interactions remain unverified.
- Production Portainer, Cloudflare and interactive-browser behavior remain to be verified.

## GitHub deployment

Extract the changes-only ZIP and upload its contents to the corresponding GitHub repository paths. Commit and rebuild/redeploy the existing instance; preserve all Docker volumes, D1/R2 state and music mounts. No PowerShell is required. Verify `/api/version` returns `18.9.8` and hard-refresh browser assets.
