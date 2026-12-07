# WASP v18.8.0d — Inline Album Expansion & Track Radio

## Changes

- **Album grid:** selecting an album expands its available tracks directly underneath that album's row. Selecting the same album again collapses it; selecting another album switches the expanded panel.
- **Artist discography:** grid-mode release details now expand beside their album tiles, immediately after the selected row, instead of appearing at the end of the discography. List view remains available.
- **Exact album-song playback:** selecting a song inside an expanded album/release plays that exact track and creates an album-scoped queue, not the artist's Most Popular/Top Songs queue.
- **Instant radio:** a button next to the player repeat control starts a temporary song radio seeded with the current track, followed by genre/artist-related tracks, falling back to other available catalogue songs when metadata is sparse. This does not create a permanent playlist.
- **Theme and responsive layout:** expansion panels use the existing WASP theme variables and adapt to mobile and desktop widths.
- **Cache invalidation:** frontend assets use the v18.8.0d version query so clients fetch updated JavaScript/CSS after deployment.

## Compatibility

This package is a complete webapp source snapshot built from the WASP v18.8.0c full-source baseline. It includes the Worker, Docker, webapp, docs, tests, and configuration scaffolding. The update changes frontend code, version metadata, and documentation only: it requires **no D1 migration, no R2 changes, no reupload of music, and no reset of users or playlists**.

**Important:** Do not replace a newer production source tree with this older snapshot. If production has commits beyond v18.8.0c, merge these frontend changes into the current tree instead. Existing server configuration, secrets, and persistent Docker volumes must remain untouched.

## Verification

1. Navigate to the Albums page and select an album in the middle of a row. Its tracks should appear immediately after that row, with later rows below the expanded panel.
2. Tap the same album to close it; tap a different album to move the panel.
3. On an artist page, select a release; confirm its tracks appear directly under that release's grid row.
4. Tap the second or third track in an expanded album; verify that exact song begins and Up Next contains the rest of that album rather than unrelated artist Top Songs.
5. Start a track, click the new **Track Radio** icon in the player, and verify the current track stays first while related available songs populate the queue.
6. Repeat on a narrow mobile browser and verify the original WASP accent/color scheme and persistent player.

Offline playback, peer availability, and externally hosted music still depend on the existing WASP server/media configuration; this update does not download music or modify streaming permissions.
