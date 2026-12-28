# WASP v19.2.0b — Progressive Local Details & Recently Added

This is Stage 3 of the established v19.2.x Progressive Browsing roadmap: server-side paginated local artist-track previews, local album-track previews, and 25-at-a-time Recently Added songs. It is independently disabled on image update by `WASP_V19_PROGRESSIVE_DETAILS=0`, even when previous Stage 1/2 features are enabled.

**Scope:** `/#artist/<name>` initially displays up to 25 local songs, and `/#album/<artist>/<album>` up to 50 local tracks in track-number order, each with Load More. Recently Added `/#recent` uses the already-shipped `/api/v19/tracks` paging in 25-song batches. Bounded queries use existing v19 indexes; they do not cause music scans or automatic migrations. HIVE and rich artist/album details remain accessible through **Open complete HIVE view**.

**Safety:** `WASP_V19_PROGRESSIVE_DETAILS=1` requires `FORCE_LEGACY=0` plus `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1`, `PROGRESSIVE_BROWSE=1`, `PROGRESSIVE_GROUPS=1`. Delists apply at the server, pagination cursors are revision/policy/identifier bound, no private playlists are returned, and album or artist local previews are never presented as full HIVE queues.

**Limitations:** Artist aliases/merges, PollenForager bios/galleries/tags, all-HIVE popular songs, multi-artist album collections, reaction controls and complete playback queues still use the legacy full-view path. This is deliberate until rich-details parity is independently verified. Noncritical visual polish and remaining full-library fallbacks are tracked in the lower-priority issue ledger. Upcoming roadmap: complete v19.2.x acceptance, then v19.2.1 HIVE fast indexing, v19.3.0 browser delta caching and v19.3.1 network/artwork stability.

**Roll back:** Set `WASP_V19_PROGRESSIVE_DETAILS=0` in Portainer and redeploy the same image without changing storage. Never restore a stale SQLite backup merely to disable this UI.
