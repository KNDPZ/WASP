# WASP v18.9.4 — Music Mount Locations & Version Sync

## Admin → Music Folders
The container directory appears above a **Host:** path for every registered root. The host path is **not automatically discoverable reliably from inside a Docker container**; bind-source paths belong to the Docker host. WASP does not mount or access `/var/run/docker.sock` for security.

For Git-backed stacks using the included `docker-compose.yml`, v18.9.4 automatically passes the existing `MUSIC_FOLDER`, `MUSIC2_FOLDER`, `MUSIC3_FOLDER`, and `MUSIC4_FOLDER` values to the gateway as `WASP_MUSIC_HOST_PATHS`. No additional configuration is required when those variables are already configured accurately. Named placeholder volumes are not displayed as physical host paths.

For a separately customized Portainer stack not using this updated Compose file, add this environment variable **inside the WASP service's `environment:` section**, matching your actual host bind mounts:

Name: `WASP_MUSIC_HOST_PATHS`

Value (a single JSON line):

```json
{"/music":"/DATA/AppData/wasp/music-merged","/music2":"/media/faspeed120/dmx-manual","/music3":"/media/ADATASU650/dmx-manual","/music4":"/media/250/DMX-MANUAL"}
```

These values are based on the ZimaOS Docker inspect output from December 14, 2026; confirm against your live Portainer Stack mounts. If a mount is added or moved, edit this variable as well. For unmapped roots, the UI states **Host path not configured in Portainer** rather than guessing.

The mapping is sent only to the authenticated admin Music Folders API. It does not affect scanning, playlist IDs, audio paths, permissions, or Docker volumes.

## Version synchronization
- `package.json`: 18.9.4
- Main `public/index.html` static sidebar label: v18.9.4
- Admin/telemetry asset cache keys: 18.9.4
- `src/index.js`: **two-line manual edit required in GitHub web editor**, since the full 300KB+ Worker file cannot safely be replaced from the local source snapshot.

At https://github.com/KNDPZ/WASP/edit/main/src/index.js change only:

```js
const BUILD_VERSION = "18.9.4";
const BUILD_LABEL = "Music Mount Locations & Version Sync";
```

The deployed Worker `/api/...` build information will remain v18.9.2 until this edit is committed and the image is rebuilt. Do not claim an update is installed merely because a GitHub release exists.

## Deployment safety
No database migrations, storage changes, or scanning policy changes. Keep the existing music and `/app/.wrangler/state` mounts. Never run `docker compose down -v`. Rebuild the WASP image, not just restart the container. Verify the displayed version on Admin and main site after refresh.
