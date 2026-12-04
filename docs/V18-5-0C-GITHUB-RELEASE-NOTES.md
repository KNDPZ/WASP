# WASP v18.5.0c — Artist Identity, Listening & Playlist Navigation

This minor update resolves inconsistent artist display names, improves the responsiveness of the Recently Listened page, and introduces compact WASP-themed numbered pagination.

### Artist identity improvements
- Merge case-only names such as `JIN` and `Jin` in artist browsing, without merging unrelated artists.
- Display stylized `KoЯn` and `Korn` together using a shared name identity.
- Safely reconcile recognizable AC/DC recordings incorrectly tagged `AC`, while retaining unrelated AC recordings.
- Apply consistent identity in artist detail, discography, similar-artist membership and relevant search paths.
- Preserve stored tags and track IDs; no destructive metadata rewrite.

### Recently Listened
- Fetch recently listened independently of slow active-stream requests.
- Add a manual refresh icon beside the green LIVE badge in Currently Streaming.
- Update live cards and indicators without rebuilding the recently listened grid or interrupting playback.

### Public playlist navigation
- Keep 50 playlists per page.
- Add numbered circular page buttons, active highlighting, bounded page ranges, ellipses, first/last («/») and previous/next controls.
- Match WASP's existing dark/lime theme.

### Compatibility
- Based on WASP **v18.5.0b**, retaining its 9-box HIVE heatmap and search optimizations.
- No new database migrations or npm runtime dependencies.
- The Git-managed Portainer Compose configuration preserves `wasp-v16` service, `wasp-v16-staging` container name, existing app volumes and the approved optional music mount slots.
- Home-server music files, peer audio routing and persistent player behavior are unchanged.

### Verification
- **299 automated Node tests passed**, including five new feature tests.
- Browser end-to-end smoke validation was attempted but blocked by the test environment's local HTTP navigation policy. Verify live playback, artist cards, recent-listening and pagination in staging before production.
- Full-source and update-only ZIPs are tested for integrity and reconstruction consistency during release packaging.

### Deployment
Use the update-only archive **only over exact v18.5.0b** or use the full-source ZIP. Preserve Portainer environment variables, music paths, named state volumes and existing image/container identity. Back up local application data; rebuild the Docker image and redeploy the existing Git-managed `wasp` stack. Do not create a second stack.
