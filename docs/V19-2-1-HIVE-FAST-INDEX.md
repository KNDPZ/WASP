# WASP v19.2.1 — HIVE Fast and Federated Indexing

This candidate is the next original v19 milestone after progressive browsing. It indexes previously synchronized public WASP peer track snapshots and provides a separate opt-in federated search API. No audio, private playlists, credentials, or arbitrary peer-supplied URLs are indexed.

## Activation and behavior

- `WASP_V19_HIVE_SEARCH=0` by default. It also requires query and search APIs, local FTS readiness, and FORCE_LEGACY=0. Fast Home is required for the browser integration.
- Apply the optional additive SQL in `scripts/v19_2_1_hive_index.sql` during maintenance, after backing up the verified database. No startup DDL/backfill.
- Existing scheduler indexes one eligible dirty shard each minute. The existing bounded catalogue refresh slot checks one peer every five minutes when the flag is enabled, preserving existing protocol, DNS checks, timeouts and snapshot size limits. Older peers returning 404 for the revision endpoint use the existing track sync path.
- Unchanged chunks keep their index; update/delete invalidates old content transactionally. A changed peer is omitted until every saved shard is ready. In-flight index jobs compare the shard token and cannot publish superseded metadata. Source identity is the registered origin plus exact remote ID.
- `GET /api/v19/hive-search?q=artist&limit=25` returns at most 50 records per page and at most 500 candidate slots per query. The two lanes alternate local and peer results, with independent relevance ranking. Short or empty pages can have a continuation cursor. Cursors reset when policy, catalogue, eligible sources, index revision, query or page size change.
- Candidate sources are registered admin peers or approved, healthy community peers with saved, complete indexed shards and a recent successful health observation (24 hours). Up to 100 unique origins. Permission revocation and local delists are checked on every search. Peer results represent last saved metadata, not a live peer availability guarantee. Older/unsupported snapshots, second-hop Mobile Bridge catalogues, unsynchronized sources, peer catalogues over the existing 6,000-track or 8 MB sync ceiling, and private content are outside the index.
- The browser uses the existing peer registry and relay for routing. If the HIVE endpoint fails on the first page it offers local indexed matches. The complete HIVE library stays available for full legacy searches, playlists and rich artist/album pages. Existing playback/queue mechanisms remain in place.

This is a source candidate. See the release checklist, validation report and deployment instructions under `docs/releases/v19.2.1/`.
