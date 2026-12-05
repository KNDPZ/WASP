# WASP v18.5.0d — Loading Animations & Refresh Icon

Minor UI update: replacing the redundant circular loading counter with six user-supplied process icons, preserving the existing progress bar and improving how loading stages reflect concurrent requests.

## Changes

- Removed the circular loading ring, ticks, and central numeric display.
- Added `singer.gif`, `songs.gif`, `playlist.gif`, `internet.gif`, `reactions.gif`, and `global-connection.gif` to the public icon pack (`public/nav-icons/`).
- Shows the supplied animation above the existing progress bar; animations run continuously for as long as their associated loading stage remains visible.
- Corrected stage reporting during concurrent loading: the label/icon now indicate the earliest unfinished initial API request instead of being selected from the number of completed requests. Parallel loading remains parallel for performance.
- The supplied `global-connection(1).gif` actually contained a static PNG. It is included as a valid GIF with the supplied pixels preserved and animated by a continuous CSS rotation while the Network peers stage is active.
- Converted the supplied `refresh.webp` artwork to `public/nav-icons/refresh.png` for the Currently Streaming refresh button, retaining click behavior and spinning its image while refreshing.
- Updated release/version labels, browser asset cache-busting, documentation index, and automated tests.

## Compatibility

- Built directly on v18.5.0c; apply the update-only package only to that exact source, otherwise use the complete archive.
- No database migration, song ID rewrite, audio or peer routing changes, or new npm dependencies.
- Existing Portainer `wasp` stack, `wasp-v16` Compose service, `wasp-v16-staging` container and all existing named volumes and optional music mounts remain unchanged.
- Maintains the v18.5.0c artist normalization, independent Recently Listened/Currently Streaming requests, pagination, search and telemetry functionality.

## Verification and deployment

- Automated tests: 304 passed, 0 failed, including five new checks for icon assets, stage transitions, removed ring, refresh busy animation and stable Compose identity.
- JavaScript syntax and release ZIP integrity verified; update-only overlay validated against exact v18.5.0c full source.
- Staging browser/live peer validation remains outstanding.
- Back up persistent WASP data and Portainer configuration, commit source changes to the Git branch used by the existing Git-managed stack, then use **Pull and redeploy** on the same stack. Do not create a second stack or change container name.
