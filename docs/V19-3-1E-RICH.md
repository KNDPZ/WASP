# WASP v19.3.1e — Rich Artist and Album Details

The default-off WASP_V19_RICH_DETAILS switch enables artist, discography and album views using /api/v19/rich-detail. Keep all progressive browsing, group, detail, query, search and Fast Home switches enabled. HIVE Search adds eligible indexed peer tracks. Existing profile route patch 1 and Collections are retained.

WASP loads up to 100 candidates per request and assembles the selected view before enabling playback. During paging, changes to catalogue revision, approved aliases, peer eligibility, HIVE revision or local delist rules invalidate the read. Requests above 5,000 candidates require the full view. Server reads can scan a large part of the database per page. Check latency and D1 read costs before broad rollout.

Artist pages reuse the existing biography, similar artist, gallery, Popular, discography, release filter and play controls. Optional enrichment requires available providers. Date metadata uses existing tables when present. HIVE listen counts on remote rows reflect stored local peer listens. Exact artist, individual credits and approved aliases are supported. Other performers on matching non-generic albums can appear in the discography. Compare ambiguous editions and punctuation or script variants with full view.

Featuring playlists requires an explicit complete-library action. Retry or select Local preview if the peer registry or a detail page fails. Other legacy routes can still load the complete library. The artwork fallback substitutes the WASP icon when a hero image fails. It cannot restore a missing file or repair a relay.

To bypass on one tab use /?wasp_rich=0#artists. For stack rollback disable WASP_V19_RICH_DETAILS and redeploy. No new database migration is required. See docs/releases/v19.3.1e for the checklist and deployment instructions.
