# WASP v19.2.0 — Progressive Playlists (Stage 1)

v19.2.0 adds a separately gated local server Playlists fast path. Server playlist summaries and tracks are paginated in groups of 50 and the browser continues using its existing audio element. No complete catalogue is required to open supported local playlists.

The feature defaults OFF (`WASP_V19_PROGRESSIVE_BROWSE=0`), and requires Fast Home, Query APIs and Indexed Search already approved. Unknown peer/missing references, HIVE playlists, account playlists and full-playlist queue actions continue using the legacy catalogue path. This avoids dropping music IDs or bypassing private playlist rules.

This is Stage 1 of the v19.2.0 work; artists, albums and deeper song pages remain on the roadmap. Consult `docs/releases/v19.2.0/RELEASE-CHECKLIST.md` before deploying.
