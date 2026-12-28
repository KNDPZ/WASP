# WASP v19.2.0a — Progressive Artists & Albums (Stage 2)

This is the **second incremental step** in v19.2.x. Server-side local artist and album *lists* page alphabetically in groups of 25 without downloading the full local + HIVE track catalogue on initial navigation. The v19.2.0 server-playlist path, Indexed Search and Fast Home are preserved.

## Explicit opt-in and safety

This release adds **WASP_V19_PROGRESSIVE_GROUPS=0** (default OFF) independently of `WASP_V19_PROGRESSIVE_BROWSE`. Your existing Stage 1 installation with `PROGRESSIVE_BROWSE=1` will **not** auto-enable Stage 2 on image upgrade. To canary this feature, `FORCE_LEGACY=0`, `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1`, `PROGRESSIVE_BROWSE=1`, `PROGRESSIVE_GROUPS=1` are all required. `GROUP_APIS` remains 0 unless separately authorized.

Read-only `GET /api/v19/artists?limit=25` and `GET /api/v19/albums?limit=25` return keyset pages with revision/policy-bound cursors; they use the existing previously operator-installed expression indexes. When any required index/backfill marker is absent, responses fail closed. Artist/album names and counts are checked against current delist policy. No automatic D1 schema change, scan or bulk backfill.

## Browsing routes and legacy preservation

- `/#artists`: first 25 **local** artists A–Z, then Load more artists.
- `/#recent/albums`: first 25 **local** albums grouped by normalized artist+album, A–Z, then Load more albums. This Stage 2 alphabetical listing is **not** the previous full-catalogue recently-added sort; the UI makes the distinction explicit.
- The existing `/#artist/...` detail page still loads the complete catalogue to preserve artist merges, popular tracks, discography, bio, gallery, peer associations and original sort semantics.
- The existing `/#album/...` detail page still loads the complete catalogue to preserve soundtrack/multi-artist grouping, track order, reactions and the full queue.
- HIVE, public/private user playlists, radio, old bookmarks and all other sections still use the previous fallback. The same player and its audio element stay mounted; a failed full-catalogue transition retains playback state.
- Local search in the progressive grid filters **only loaded rows**, with disclosure; it is not a global or HIVE-wide search.

## Limitations / next roadmap stage

Artist identity aliases/merges, newer-first albums and artist/album details still need a more advanced indexed view model. The following progressive milestone will implement detail pages and song browsing without silently dropping HIVE references, while preserving local and peer identity isolation. Delayed playlist-detail skeleton / early Load more layout are tracked as **P2**, not v19.2.0a rollout blockers unless a loading/data-integrity failure is reproduced.

## Rollback

Set `WASP_V19_PROGRESSIVE_GROUPS=0` and redeploy the same stack to restore Stage 1 behavior without database rollback. For broader failure set `WASP_V19_PROGRESSIVE_BROWSE=0` or `WASP_V19_FORCE_LEGACY=1` as appropriate. Never delete Docker volumes or overwrite newer user data with an older database snapshot solely to change the browser feature state.
