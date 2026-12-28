# WASP v19 — Deferred issue ledger (noncritical unless evidence changes)

- **P2 UI/Loading:** Playlist detail can briefly show a large blank area and early 'Load more songs' while detail data fetches. Stage 1 production browser checks 8/8 passed; preserve roadmap priority.
- **P2 Fallback:** HIVE/user playlists and unreconciled local playlist references still call full legacy catalogue. Federated indexing v19.2.1 is planned.
- **P2 Detail completeness:** Stage 3 local artist/album previews do not display complete BioScrapper/PollenForager data, aliases, gallery, HIVE discography, multi-artist soundtracks, or all-song album queues without using full view. Preserve original rich view until parity is safe.
- **P2 Navigation polish:** Re-rendering progressive list after a page fetch may visibly repaint/placeholders before records arrive; improve skeletons and scroll restoration only after roadmap gates.
- **P2 Search:** Indexed Search applies only locally; HIVE-wide search is v19.2.1. Positive live search delist test wasn't completed while an active hidden artist rule existed (the owner intentionally removed rules for listening), though separate resolver delist test passed 5/5.
- **P2 Operations:** Occasional Caddy broken-pipe log on cancelled large `/api/tracks` delivery; no evidence of database corruption and CPU spike later returned to normal. Monitor trends rather than treat one warning as a blocker.
- **Safety escalation:** Any actual hidden track exposure, private data leak, missing playlist tracks, queue truncation, playback interruption, unexpected full rescan, persistent high CPU/OOM, or user data loss is **P0/P1** and halts canary activation.
