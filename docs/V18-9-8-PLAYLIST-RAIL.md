# WASP v18.9.8 — Playlist rail & floating song-list controls

**Upgrade directly from v18.9.7d.** The v18.9.7e playlist ordering and animations are included; do not install that update first. No database schema migration or music rescan is required.

The My Playlists rail slides in and shifts the desktop site's main content, leaving the player mounted and uninterrupted. Selecting a playlist opens a second, floating song list; it does not shift the page again. On narrow mobile widths both panels overlay the page. Outside clicks close the song list first, then the rail on a subsequent click; Escape does the same.

Both panels have three actions. Left **Settings** navigates to `/#user/private`, where the existing Spotify/Deezer recreate/import controls live; right **Settings** opens the selected playlist's normal page, including cover, name and public/private settings. **Delete** toggles deletion mode. In rail deletion mode hovering a playlist shows a red trash control rather than Play; a confirmation is required to delete the playlist. In song deletion mode hovering a song shows the red trash control in place of the green Play overlay; clicking deletes only that entry from the selected playlist, without deleting music. Click Delete again to exit the mode. **Close** dismisses that panel.

The existing Create Playlist control creates an empty private playlist. Public/private and unfinished playlists are shown together, with unfinished imports last. Dragging playlists and their songs saves order to the existing settings and playlist track-order storage. Dragging songs or albums from WASP onto playlist cards preserves existing behavior: album drops prompt for confirmation, and neither drop automatically opens the song list. Play icons remain above playlist artwork mosaics.

Track removal supports both local IDs and `peer:<hash>` references through `DELETE /api/user/playlists/:id/tracks` with a JSON body `{ "track_id": "..." }`. It checks ownership and removes only the `user_playlist_tracks` relationship. The existing playlist delete API removes the user's playlist and its cover, not its source tracks. Song and playlist sorting require no new tables.

## Upgrade and validation

1. Upload the extracted **changes-only** ZIP contents to the matching paths in `KNDPZ/WASP` at exactly v18.9.7d; keep folder paths intact.
2. Commit, rebuild and redeploy the usual image without changing mounts, D1/R2 volumes or music folders.
3. Check `/api/version` displays `18.9.8`. Hard-refresh the web page to load the new JS and CSS.
4. Test rail layout, floating song list, both Settings buttons, delete toggles on a temporary playlist, local and peer song removal, drag ordering, and the two-stage outside-click dismissal.

Deletion is irreversible from this UI. A playlist delete confirms first; song deletion requires explicitly enabling song-delete mode. A full live-browser deployment test is still necessary to validate interactions on the target server.
