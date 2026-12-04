# WASP v18.5.0c — Artist Identity, Listening & Playlist Navigation

This minor release addresses inconsistent music artist labels, separates live-stream refreshes from the recently listened timeline, and adds compact numbered pagination to the public playlists browser. It preserves the v18.5.0b heatmap and earlier search optimizations.

## Artist names and catalogue display

- Artist cards and artist search use a shared, case-insensitive display identity. `Jin` and `JIN` now appear as one artist; `Jinjer` and `Jinu` remain separate artists.
- Cyrillic lookalike letters in stylized credits are normalized for grouping: `KoЯn` and `Korn` resolve to the same display artist. The canonical display is `Korn`.
- The incomplete tag `AC` can be grouped under `AC/DC` **only for a recognized AC/DC track title or album** and **only when `AC/DC` is already represented in the same catalogue**. Other songs by an unrelated `AC` remain separate. This rule intentionally does not make every `AC` track an AC/DC song. Correct embedded metadata for unidentified tracks.
- Artist detail discographies, playlist-featuring counts, linked names, and similar-artist library-presence indicators share the catalogue identity logic where applicable.
- This is **read-only presentation normalization**. It does not change file tags, database rows, track IDs, audio routes, playlists, or delist rules.

## Recently Listened and Currently Streaming

- `/#listened` now requests the recent-listening timeline and active streams independently, so slow active-stream responses cannot hold up the recent song cards.
- The **Currently Streaming** header has a small `↻` refresh button directly beside (to the left of) the green **LIVE** badge.
- Refreshing active streams updates the live region without remounting or rebuilding recently listened song cards or the persistent player.
- Recently listened still refreshes periodically on its tab; the full active-stream tab also has a periodic refresh. Fetching recently listened from slow peers can still take time; this change eliminates the added delay from also awaiting active-stream requests.

## Public playlist pagination

- The `/#playlists` browser retains **50 playlists per page**.
- WASP-themed rounded/circular page number buttons, a selected-page indication, `…` for omitted pages, and first/last `«`/`»` controls are added alongside Previous and Next.
- Controls keep page numbers bounded for large collections, preserve accessible labels, and scroll the playlist browser back to the top on page changes.
- Playlist details, audio queues, playback and database content are unchanged.

## Docker and Portainer identity

- Compose service remains `wasp-v16`, container name stays **`wasp-v16-staging`**, and image name remains `wasp-v16:staging`.
- Existing database and application named volumes are unchanged.
- The previously approved optional Portainer storage settings `MUSIC2_FOLDER`, `MUSIC3_FOLDER`, and `MUSIC4_FOLDER` are retained. Unused slots use the designated empty named volumes; explicitly configured slots use read-only music paths. Existing `/music` remains unchanged.
- No database migration or new runtime dependency is needed.

## Validation and rollout

- 299 Node automated tests passed, including five new v18.5.0c tests for naming identity, cautious AC/DC classification, peer/source aggregation, independent recent refreshes and playlist controls.
- Static JavaScript syntax and archive integrity checks should be included in release packaging.
- An end-to-end Chromium navigation attempt was **blocked by the test environment's local-network policy** and must not be described as a passing live-browser test.
- Back up Docker local-state and Portainer settings. Validate on staging with real AC/DC, KoЯn, JIN/Jin and active peer sources before deploying to production.
- When using a Git-managed Portainer Stack, ensure the permanent Compose music-mount settings are present in the repository revision before selecting **Pull and redeploy**.
