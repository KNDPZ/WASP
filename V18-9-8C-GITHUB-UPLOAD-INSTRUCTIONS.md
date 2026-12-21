# WASP v18.9.8c — GitHub Upload (No PowerShell)

This changes-only update applies to your existing **WASP v18.9.8b** source, including the v18.9.8a click hotfix.

1. Retain a current verified backup of WASP persistent state and music mount configuration.
2. Extract `WASP-v18.9.8c-GITHUB-UPDATE-ROOT-READY.zip` locally. Do **not** upload the ZIP itself as a normal GitHub repository file.
3. In `https://github.com/KNDPZ/WASP`, upload and replace each extracted file in its matching repository folder. Keep the `public/`, `src/`, `tests/` and top-level paths intact. Include `public/playlist-rail.mjs` and the new `tests/v18_9_8c_playlist_admin_dragout.test.mjs`.
4. Commit to the branch your deployment builds from. If you use automated GitHub builds, confirm their success.
5. Rebuild/redeploy your current WASP Docker image/container through your normal GitHub/Portainer workflow. **Do not delete or recreate the persistent volumes and music directories.** A GitHub commit alone does not update an already-running `wasp-v16:staging` container.
6. Confirm `/api/version` returns `18.9.8c` and hard-refresh the WASP website.
7. Verify administrator playlist creation and access, admin server playlist display, public/private track layout, delete-mode pulse, drag-out deletion and dragging artwork to Create Playlist, and centered gallery arrows.

**Important:** Only apply this changes-only ZIP to v18.9.8b. Use the complete-source ZIP when replacing a source tree that does not match that baseline.

The server-side admin playlist namespace is separate from ordinary user playlists. Server-created playlists appear in the admin rail as a distinct section and open their normal `#playlist/` page; they are not silently converted to private account playlists.
