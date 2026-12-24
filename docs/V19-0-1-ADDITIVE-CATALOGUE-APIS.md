# WASP v19.0.1 — Additive Paginated Catalogue APIs

This release adds a **disabled-by-default, read-only, same-origin shadow API** for small bootstrap, track, playlist, artist and album pages. The WASP web player, mobile clients and HIVE peers continue using `/api/tracks`, `/api/playlists`, and the original startup flow. No music rescan, D1 schema change or new cache is introduced.

The feature remains off unless **both** `WASP_V19_FORCE_LEGACY=0` and `WASP_V19_QUERY_APIS=1` are explicitly configured on an isolated test deployment. The new grouped artist/album endpoints need D1 query-cost and policy parity validation before general enablement; v19.0.2 is reserved for indexing and shadow comparisons.

New endpoints under `/api/v19/`: `capabilities`, `bootstrap`, `tracks`, `playlists`, `artists`, `albums`. Page limits are 12/100/50/25/25 respectively; `nextCursor` is keyset-based and invalidated by catalogue revision or changed delist policy. Hidden-by-policy track records are excluded, visible delisted songs remain marked as delisted, and responses are always `no-store`. Playlist results are summary-only; no private account playlists are exposed. `capabilities.search.available=false` correctly indicates server-side search is **not yet shipped**.

See `docs/releases/v19.0.1/` for checklist, API contract, rollback, GitHub instructions and tests. The 34 pre-existing legacy test failures are documented and not claimed to be resolved. This is a **source-tested candidate, not production-approved**.
