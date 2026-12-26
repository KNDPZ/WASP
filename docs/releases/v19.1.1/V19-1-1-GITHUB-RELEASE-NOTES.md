# WASP v19.1.1 — Fast Home & Independent Player Startup

**Base:** WASP v19.1.0 (exact source baseline)
**Release type:** Opt-in browser performance milestone
**Status:** SOURCE-TESTED RELEASE CANDIDATE — NOT PRODUCTION-APPROVED

## What's new

### 1. Fast Home — real clickable songs without a full catalogue download
- Adds a bounded startup negotiation (`/api/v19/status`, `/api/v19/capabilities`) and a `GET /api/v19/bootstrap?limit=12` initial load.
- Renders working recent-song controls, an artist/album preview based on those records, server playlist summaries, the configured featured section and RSS where applicable.
- Does not fetch the entire `/api/tracks` catalogue on the new Fast Home startup path. The existing HTML audio element, queue handlers, media routing and account controls remain mounted.
- The page explicitly identifies the result as a **local Fast Home preview**, not the complete HIVE catalogue. Clicking deeper music sections fetches the full legacy catalogue on demand. Those sections are scheduled for progressive loading in v19.2.0.

### 2. Indexed local search in the web interface
- Integrates the v19.1.0 FTS5 server-side track search with the Home search field, bounded to 25 results per page with a 'More search results' control.
- New input cancels stale searches and avoids waiting on an outdated request. Queries under two characters show guidance.
- HIVE-wide discovery remains available through the legacy full catalogue; fast federated search is planned for v19.2.1. No existing global search is deleted.

### 3. Independent playback and queue recovery
- Adds `GET /api/v19/resolve?id=<track-id>` for an indexed, bounded batch of up to 12 distinct local tracks, applying the same server-side delist policy as browsing.
- A saved playback queue of up to 12 track IDs may be restored without downloading the entire catalogue. Longer queues and unresolved tracks automatically use the existing full-catalogue restoration path rather than truncating or replacing user queues.
- The existing player audio element is never recreated when switching between Fast Home and deeper views; a failed full-catalogue transition retains the prior player metadata and offers a return to Fast Home.

### 4. Fail-closed rollout and database safety
- New `WASP_V19_FAST_HOME` environment switch, **default 0 (OFF)**. The existing `WASP_V19_FORCE_LEGACY=1` still wins over any experimental flag.
- Fast Home is offered only when both the optional v19.0.2 catalogue indexes and v19.1.0 FTS5 search index/backfill are installed and verified.
- If configuration, indexes, capability negotiation, policy validation or player-queue restoration fails, the browser uses the existing legacy loader.
- No automatic index migration, music rescan, music-folder change, database table deletion or background full-catalogue download is introduced.
- Emergency browser override: add `?wasp_fast=0` to use the legacy loader for that navigation. Server emergency override: `WASP_V19_FORCE_LEGACY=1` or `WASP_V19_FAST_HOME=0`, then redeploy settings.

## Compatibility

- `/api/tracks`, `/api/playlists` and their legacy payloads are unchanged.
- Existing WASP Mobile, older web clients and HIVE peers may continue using the legacy API.
- Existing playlists, accounts, private profiles, social features, delists, scanner, radio, telemetry and audio streams remain in place.
- Fast Home is currently **local-catalogue first**. Remote HIVE search and progressive artist/album navigation remain pending v19 milestones.

## Verification and caveats

- New isolated Worker/SQLite tests include both index-readiness gates, original and legacy switches, delist privacy, 12-ID restoration, malformed requests, search and a 100,000-track indexed lookup fixture.
- **73/73 focused checks passed.** The full suite completed **586 passes / 34 inherited failures**, compared with **572 passes / the same 34 failures** in the unmodified v19.1.0 baseline; **zero newly failing tests**. See `VALIDATION-REPORT.md` for details.
- Live D1 performance/read costs, actual Docker/Portainer operation, real-browser audio playback, AWS/Tailscale startup P95, scanner soak, 100 concurrent listeners, migration backup/restore and rollback rehearsal have **not** been verified. Browser navigation from this testing environment was blocked by its administrator policy.
- This source release must not be described as production-ready until the staging checklist is completed.

## Deployment and rollback

1. Confirm the installed source tree matches v19.1.0. Preserve its Git SHA, Docker image, configuration, D1 and persistent-storage backups.
2. Apply the changes-only package to the corresponding paths, or use the full source ZIP for an isolated build. Do not overwrite any newer working tree blindly.
3. Keep all v19 experimental switches disabled during initial upgrade. Test the legacy startup and playback unchanged.
4. In a **staging database**, manually apply and verify the v19.0.2 catalogue indexes and v19.1.0 FTS5 migration/backfill; verify backup/restore and D1 read/write usage.
5. In staging only, set `WASP_V19_FORCE_LEGACY=0`, `WASP_V19_QUERY_APIS=1`, `WASP_V19_SEARCH_APIS=1`, and `WASP_V19_FAST_HOME=1`. Check `/api/v19/capabilities` reports `resources.fastHome=true` before testing Fast Home.
6. Compare `/#home` with `?wasp_fast=0#home`, verify no `/api/tracks` request during Fast Home startup, test search and playback, and then test switching to artist/album/playlist/profile views while a song plays.
7. Do not promote to `nullsec.site` until the checklist is complete. Use `WASP_V19_FORCE_LEGACY=1` or `WASP_V19_FAST_HOME=0` as the first rollback; previous-image rollback remains available.

## Known limitations and remaining roadmap

- Long saved queues and direct links to catalogue-heavy sections still use the full legacy startup.
- Recent-artist/album cards are previews from the bounded recent-track response, not global indexes.
- Remote HIVE matches are not part of fast indexed search until v19.2.1.
- Full regression suite includes 34 pre-existing failures requiring triage.
- Next: **v19.2.0 — Progressive Artist, Album, Track and Playlist Browsing**.

**No production deployment, GitHub push or database migration has been performed by this release preparation.**
