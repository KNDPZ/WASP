# WASP v18.8.0c — Mobile Player Visibility Controls

A small, **mobile-only** music-player update built on WASP v18.8.0b. Desktop navigation, player layout and controls are unchanged.

## What changed

- Replaced the two-line player tab with **two separate arrow buttons** on mobile:
  - **Left arrow down:** collapse the entire persistent player without pausing the song. While collapsed, the same arrow points **up** and restores it.
  - **Right arrow up:** show or hide the Heart, Stars, Repeat and Add to Playlist tray. Appears only when a track is selected (playing or paused); disappears when no track is loaded or the track ends.
- The two arrows are automatically centered as a pair when a track is loaded, and the **single left arrow** remains centered when there is no track.
- When the player is empty, the album art, track title, artist and volume controls are tucked away. Playback controls and seek bar remain in the expanded player.
- The collapsed player occupies only a small arrow-control strip; page content gains the space normally used by the player.
- Collapsing the player also dismisses the open Lyrics and Up Next panels, and closes temporary volume/reaction popovers; underlying playback continues uninterrupted.
- Existing mobile full-window Lyrics/Up Next, clickable artist, title marquee, vertical volume popover and six primary transport controls are preserved.

## Upgrade

- Apply `WASP-v18.8.0c-update-only-from-18.8.0b.zip` **only to an exact v18.8.0b source tree**, or deploy the full-source archive.
- Commit the changes to `KNDPZ/WASP` branch `main`, then rebuild and redeploy the Git-managed Portainer `wasp` stack.
- Keep Compose service `wasp-v16`, container `wasp-v16-staging`, and all environment variables, media mounts, credentials and named volumes unchanged.
- No database migration or new environment variables. Do not remove Docker volumes.
- Force-refresh Android Chrome after deployment to load frontend assets marked `?v=18.8.0c`.

## Tests and limitations

- **364 automated Node tests passed** including six v18.8.0c regression checks.
- An isolated Chromium browser fixture used the actual WASP player markup, stylesheet and selected real control handlers. The idle, loaded, collapsed, restored and reaction-drawer states passed at widths **360, 393 and 760px**. Desktop controls remained in place at **761 and 1080px**, including responsive transitions back to mobile.
- These offline tests did not involve live network streaming, a real Android Chrome session or deployment on ZimaOS. Verify song playback, pause/resume, the Up Next and Lyrics panels, and the collapsed player after deploying.
