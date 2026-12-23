# WASP v18.10.0c — GitHub upload

1. Use the **changes-only ZIP** when the existing GitHub branch is at WASP v18.10.0b. Do not upload the ZIP itself to the repo as a single file.
2. Extract it. Upload the extracted contents to the repository root, preserving exact folder paths (`src/`, `public/`, `tests/`, `docs/`, etc.). Replace existing matching files.
3. Commit the changes, rebuild the WASP Docker image from the updated repo and redeploy the existing Portainer stack.
4. Keep D1/R2 volumes, `/music*` mounts, user playlist data and PollenForager settings. **Do not use `docker compose down -v`.**
5. Check `/api/version` for `18.10.0c`, then hard-refresh the browser (Ctrl+Shift+R).
6. Confirm Find Users lists an older user whose discovery option was previously disabled. Open that profile as an anonymous guest and confirm the photo and public playlists are visible, the bio preference is respected and private playlists remain absent.

The complete-source ZIP is for replacing the entire WASP source tree, not for a one-file upload. No PowerShell scripts are necessary.
