# WASP v18.9.7d — Direct GitHub Upload (No PowerShell)

1. Confirm that your WASP repository is at the v18.9.7c baseline; back up your current WASP state and configuration.
2. Download `WASP-v18.9.7d-GITHUB-UPDATE-ROOT-READY.zip` and extract it locally. Do **not** commit the ZIP file itself.
3. Commit the **extracted contents**, preserving paths (`public/`, `src/`, `scripts/`, `tests/`, etc.). GitHub's web uploader may flatten folders: check the pending paths before committing, or use GitHub's web editor for each changed file.
4. Wait for GitHub Actions to build the updated image or redeploy your existing source-build stack. Pushing GitHub code alone does not replace the running Docker container.
5. Keep the existing `/app/.wrangler/state` Docker volume, WASP music mounts, environment and secrets. Never run `docker compose down -v`.
6. Confirm `/api/version` shows `18.9.7d`, hard-refresh your browser, sign in as a normal user, click **My playlists**, and check all public/private/unfinished entries.
7. Create an empty playlist, open its Settings, change Public/Private if desired, import a Spotify/Deezer playlist, and test dragging a song and an album. Album drops must request confirmation.

## Known constraints

- The new drawer is browser-side UI; its content is only available to the signed-in playlist owner. Individual playlist visibility is controlled by the original server-authenticated settings dialog.
- Peer songs can be added only when their source reference is valid and reachable; unavailable recordings continue to appear as missing items.
- Drag-and-drop relies on desktop browser pointer/drag support; use the track + action on touch devices.
- Production browser and ZimaOS tests remain to be done after deployment.
