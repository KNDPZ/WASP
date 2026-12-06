# WASP v18.8.0b — Mobile Player Controls Refinement

Mobile-browser-only update to the persistent music player. **No desktop-layout or desktop-control behavior changes.**

### Improvements
- Redesigned mobile player with a top row for cover artwork, bold scrolling track title, clickable artist and speaker/volume control.
- Six primary playback controls: Shuffle · Previous · Play/Pause · Next · Lyrics · Up Next.
- Two-bar reaction drawer now contains Heart, Stars, Repeat and Add to Playlist. Existing Repeat/Add buttons are reused rather than duplicated, and return to the desktop control row automatically above 760px.
- Full-window mobile Lyrics/Up Next views have no redundant title/close bar. Tap the player icon once to open and once again to close.
- Vertical mobile volume slider opens above the speaker icon; mute/zero volume correctly uses the muted icon.

### Upgrade
- **Patch:** apply `WASP-v18.8.0b-update-only-from-18.8.0a.zip` to an **exact v18.8.0a** source tree.
- **Alternative:** `WASP-v18.8.0b-full-source.zip` for a complete deployment source.
- Git-managed Portainer Stack `wasp`: commit/push `main`, then pull/rebuild/redeploy the stack.
- Keep the Compose service `wasp-v16`, container `wasp-v16-staging`, current environment values, mounts and named volumes.
- No database schema migrations, no new variables, no persistent data changes.
- After deploying, refresh mobile Chrome to load the `?v=18.8.0b` frontend assets.

### Verification and caveats
- Automated Node tests and isolated Chromium responsive smoke checks are documented in the included test report.
- Live streaming and actual deployment on ZimaOS were **not** performed in the build environment; verify audio playback and peer playlists after deployment.
- Desktop player, admin tools, other pages, authentication and storage APIs were not modified for this release.
