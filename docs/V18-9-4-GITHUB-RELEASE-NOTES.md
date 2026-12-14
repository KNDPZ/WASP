# WASP v18.9.4 — Music Mount Locations & Version Sync

### Improvements
- Admin → Music Folders displays each Docker container music root alongside its matching host-side bind-mount source, derived from the same `MUSIC_FOLDER` / `MUSIC2_FOLDER` / `MUSIC3_FOLDER` / `MUSIC4_FOLDER` Compose variables; custom stacks can set `WASP_MUSIC_HOST_PATHS` explicitly.
- Clear indicator when the host path has not been configured; no inaccurate host-path guesses.
- Updates static website, admin assets, package metadata, README and documentation to v18.9.4.
- Includes a mandatory two-line Worker build label change in `src/index.js` to make the installed version and GitHub release comparison accurate.

### Compatibility
- No music moved, deleted or renamed.
- No D1 or R2 migration.
- No change to automatic music scanning or SHA-256 fallback behavior from v18.9.3.
- Existing ports, bind mounts, state volume and playlists remain unchanged.

### Deployment
Upload the `GITHUB_FILES` contents and edit two Worker build constants per START-HERE.txt, then rebuild and redeploy the Docker image. Set `WASP_MUSIC_HOST_PATHS` to your live Docker bind mounts in Portainer.

### Testing
Static/syntax checks and focused mapping tests passed locally. Not yet tested on live ZimaOS or GitHub Actions. Version accuracy depends on rebuilding the image after the GitHub update.
