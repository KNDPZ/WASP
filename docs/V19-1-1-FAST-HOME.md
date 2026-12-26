# WASP v19.1.1 — Fast Home, independent player and indexed search

Fast Home is the first opt-in user-visible v19 loading-speed milestone. It is **local-catalogue-first**, not the final progressive/federated browser.

## Startup path

1. The unchanged HTML/application shell and audio player mount normally.
2. For `/#home`, the browser asks `/api/v19/status` and `/api/v19/capabilities` whether fast mode is enabled **and** both database index migrations are verified.
3. If ready, `/api/v19/bootstrap?limit=12`, `/api/site` and (for short restored queues only) `/api/v19/resolve` are requested. `/api/tracks` is not requested for this first fast screen.
4. Recent songs, illustrative artist/album previews and server playlist summaries appear with clickable track controls. The local indexed search uses `/api/v19/search`.
5. Deeper artist/album/playlist and HIVE views trigger the preserved full-catalogue loader on demand until v19.2.x upgrades those views.
6. On any prerequisite error, missing index or unrepresentable saved queue, the browser automatically starts the legacy loader; no partial Home is passed off as complete.

## Flags and safeguards

Default flags: `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_SEARCH_APIS=0`, `WASP_V19_FAST_HOME=0`. To test on an isolated database **after** installing v19.0.2 indexes and the v19.1.0 FTS5 index/backfill, set: `FORCE_LEGACY=0`, `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1` using full `WASP_V19_` prefixes.

Use `?wasp_fast=0` to force legacy loading in the browser even when the server is prepared. Set `WASP_V19_FORCE_LEGACY=1` in the server environment to disable all experimental features centrally.

Playback, session privacy, delists and account rules are not moved into a new page or WebView. No audio bytes are prefetched or cached. A saved playlist/queue longer than 12 IDs takes the conservative legacy path to avoid truncation. Fast search currently covers only the indexed local library; federated HIVE search will follow in v19.2.1.

## Production rollout blockers

Actual Cloudflare D1 index quotas and migration backups, Portainer staging, browser smoke playback, scanner soak, 100-user load and rollback rehearsal remain required. Do not claim this source release passes those tests without evidence.
