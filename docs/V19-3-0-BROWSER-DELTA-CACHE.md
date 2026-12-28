# WASP v19.3.0 — Revision-Aware Browser Delta Cache

Optional Fast Home and progressive browsing transport. Default off. No migration. On an HTTPS origin or localhost, enable WASP_V19_BROWSER_DELTA_CACHE=1 alongside existing Fast Home, query and search APIs and ready indexes. Keep force legacy off. Check status and capabilities. Use /?wasp_delta=0#home for a per-page comparison.

The browser stores at most 32 public pages up to 128 KiB each in IndexedDB wasp-public-pages-v1. Entries older than 24 hours cannot be reused. Expiry does not physically erase data. A session or policy switch replaces the active scope on the next successful cache write. Login, registration, logout and observed rule changes request a best-effort reset. Storage is readable by the same browser origin. Use separate browser profiles for shared devices.

The client sends X-WASP-Delta and, when available, X-WASP-Base with a scoped digest, page checksum and ordered row fingerprints. The Worker first generates a fresh filtered page. It returns a snapshot, a validated acknowledgement or a replacement order with additions, changed rows and removed positions. The browser validates the reconstructed page, including revision, cursors, ordering and row contents. The complete replacement order removes dropped rows. A policy or session change prevents reuse. No cache-only display when offline. Existing open views still follow ordinary refresh intervals.

Eligible pages include bootstrap, tracks, playlists, playlist tracks, artists, albums and local artist/album tracks. Search, HIVE, queue resolution, audio, private playlists and account endpoints bypass this store. This feature does not eliminate DB reads or legacy full-view requests. It adds hashing work and request headers. Storage denial, unsupported crypto or a server with the feature disabled can still use the live API. Clear only this database with all other tabs closed if manual cleanup is needed.

See docs/releases/v19.3.0 for deployment, rollback and evidence.
