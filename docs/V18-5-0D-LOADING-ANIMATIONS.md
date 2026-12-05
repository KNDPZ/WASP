# WASP v18.5.0d — Loading Animations & Refresh Icon

This minor visual update retains the existing WASP progress bar while removing the redundant circular percentage/tick indicator. Six supplied icons appear above the bar, matching the currently active loading stage:

| Stage | Asset |
|---|---|
| Songs, artists and playlists | `public/nav-icons/singer.gif` |
| Songs | `public/nav-icons/songs.gif` |
| Playlists | `public/nav-icons/playlist.gif` |
| Site | `public/nav-icons/internet.gif` |
| Reactions | `public/nav-icons/reactions.gif` |
| Network peers | `public/nav-icons/global-connection.gif` |

The four initial catalogue calls remain concurrent to avoid making startup slower. While they overlap, the loader chooses the first *unfinished* request in the list; a completed stage is never shown in response to an unrelated completion. Once the initial requests resolve, the boot UI shows the general assembly label during final preparation, then Network peers during federation. GIF playback loops while a stage remains active; each stage changes only when its stage changes. The user-provided network icon was actually a static PNG despite its `.gif` extension, so this release converts it to a valid GIF and rotates it with CSS while active. The supplied five other GIFs retain their animation.

Currently Streaming's refresh button now uses `public/nav-icons/refresh.png`, converted from the supplied `refresh.webp`, with the existing busy spinning behavior applied to the artwork rather than the entire button. Existing refresh click logic and Recently Listened isolation remain unchanged.

- No database migrations, track ID changes, peer routing changes, or new dependencies.
- The Portainer `wasp` stack's `wasp-v16` service and `wasp-v16-staging` container name remain unchanged.
- Existing `/music`, optional `/music2`–`/music4` and persistent WASP data mounts remain intact.
- Verify in staging after redeploying the existing stack. Real network timings depend on connected peers.
