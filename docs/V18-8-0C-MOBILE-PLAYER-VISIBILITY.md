# WASP v18.8.0c — Mobile Player Visibility Controls

The persistent browser player remains **unchanged on desktop**. This update applies only when the viewport is 760px wide or narrower.

## Mobile behavior

| Song state | Expanded player | Collapsed player |
| --- | --- | --- |
| Nothing selected | Centered **down** arrow, six playback controls and seek bar; no empty artwork/title/artist/volume | Centered **up** arrow to restore the player; no reaction arrow |
| Playing a song | **Down** arrow on left, reaction **up** arrow on right, full track information and controls | **Up** arrow to restore on left, reaction **up** arrow on right; music keeps playing |
| Song paused | Same as the playing state | Same as the playing state; the paused track is retained |
| Song ends without another track | The artwork/title/volume row and right reaction arrow disappear | Only the restore **up** arrow remains |

The right reaction arrow opens/closes a floating tray containing the original Heart, Stars, Repeat and Add to Playlist controls. It can be used even when the main player is collapsed. Clicking the left arrow never starts or pauses playback. When the player is collapsed, any open Lyrics, Up Next, volume or reaction window is dismissed.

The existing mobile player title marquee, clickable artist, volume slider, lyrics and queue toggles remain. All desktop controls return to their original DOM location above 760px.

## Upgrade and verification

- Apply the update-only patch **only to v18.8.0b** or use the full-source archive.
- Rebuild and redeploy the existing `wasp` Portainer Git Stack. Retain the `wasp-v16` service, `wasp-v16-staging` container, all volumes and environment variables.
- There are no migrations or new environment requirements.
- Test in Android Chrome: first with no song selected, then with one playing, then paused; collapse and restore the player; use the right arrow to open and close Heart/Stars/Repeat/Add to Playlist.
- Check the same site in desktop browser: the original layout, repeat, playlist, reactions and volume controls should remain unchanged.

Offline tests passed; production Android streaming has not been verified in this release build.
