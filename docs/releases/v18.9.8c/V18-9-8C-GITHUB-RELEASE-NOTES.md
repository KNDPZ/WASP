# WASP v18.9.8c — Admin Playlist Access, Drag-Out Editing & Gallery Polish

This release restores administrator use of the My Playlists workflow and adds faster, more direct playlist editing while preserving music and existing playlist data.

## What's New

- **Administrator playlist access restored.** Authenticated admins can add, create and manage playlists in their isolated WASP admin playlist workspace without registering another user account. Existing administrator-created server playlists appear separately as **Server playlists · Admin** in My Playlists; selecting one opens its existing server playlist page rather than treating it as a personal playlist.
- **Aligned playlist tables.** Public and private playlist pages use consistent, width-aware rows for song title, album, artist and available metadata. Layout responds to the actual content width even when the playlist rail is open.
- **Drag-to-remove songs.** Drag a song more than 72 CSS pixels outside the floating song list. It turns red and shows a removal hint; releasing removes only that song from that playlist. Audio files, track IDs, other playlists and reactions remain untouched. Normal in-list drag continues to reorder songs.
- **Drag-to-delete playlists.** Drag a playlist sufficiently far outside the playlist list. The red state indicates removal; releasing opens a deletion confirmation before any change. Normal in-list drag still reorders playlists.
- **Delete-mode animation.** The red Delete buttons in the playlist and song panels pulse gently while their respective delete mode is active. Reduced-motion preferences are respected.
- **Drop onto Create Playlist.** Drag a song, currently playing track artwork or a playable album onto **Create Playlist**. WASP immediately creates a private playlist containing the selected recordings, using the existing validated batch-copy API. No album confirmation or extra song-list opening is required for this special drop target.
- **Centered gallery controls.** Replaced typographic arrows with matching vector chevrons centered inside their navigation circles.
- Updated main release label and browser asset cache versions to **v18.9.8c**.

## Compatibility

- **Upgrade baseline:** WASP v18.9.8b.
- Existing administrator user-playlist namespace remains private; server playlists are displayed separately.
- Uses existing playlist routes and database tables. **No schema migration or music scan required.**
- No changes to saved audio, track identifiers, playlist membership except when an admin/user explicitly removes an item, music mounts, scanner hashes, playback or PollenForager.
- The drag-out removal threshold is deliberate: normal dragging within the rail is not a delete operation.

## Testing

- 8 new targeted checks passed, including admin authorization boundary, responsive layout, drag-out threshold, safe deletion route, atomic create-and-add and gallery icons.
- Full Node test suite: **476 passed / 22 failed** (22 existing baseline failures, mostly outdated release-string assertions).
- Chromium responsive row checks at 1800, 1280, 960 and 600 px passed without table overflow.
- JavaScript syntax and extracted ZIP/hash integrity checks passed.
- Live authenticated browser and Portainer deployment verification remain outstanding.

## Deployment

1. Back up WASP's persistent state (especially if it has changed since the previous verified backup).
2. Extract the **v18.9.8c GitHub changes-only ZIP** and upload its contents into the same repository paths of `KNDPZ/WASP`.
3. Commit the changes and rebuild/redeploy the existing WASP instance. Uploading source files to GitHub by itself does not replace the running container.
4. Preserve the existing state volume, D1/R2 persistence, music bind mounts, configuration and credentials.
5. Confirm `/api/version` reports `18.9.8c`; hard-refresh, then verify admin playlists, public/private playlist rows, drag-to-remove, drag-to-create and gallery arrows.

**Release:** 18.9.8c  
**Upgrade from:** 18.9.8b  
**PollenForager changes:** None
