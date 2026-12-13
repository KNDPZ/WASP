# WASP v18.9.0 — Progressive Startup & HIVE Loading Optimization

**Purpose:** Reduce the time users spend stuck at **Network peers** without removing federation, changing music ownership, or pausing the player.

## Startup flow

1. Load local catalogue, playlists, site metadata and reaction summaries concurrently, as before.
2. Request the approved peer registry and stored HIVE catalogue snapshots with independent **1.8-second** deadlines. Cached primary-peer tracks and playlists can populate the first screen. If the registry is unavailable, local music remains usable rather than waiting on untrusted sources.
3. Reuse successful boot-time peer registry and snapshot reads for the next 10 seconds to avoid immediately repeating D1/registry requests. Render the first usable WASP screen and hide the blocking boot screen. Only after that, schedule an asynchronous full peer refresh.
4. The nonblocking refresh requests the peer registry **once**, updates HIVE snapshots, performs catalog/version checks, then refreshes peer playlists (5-second per-request deadlines), reactions and federated play counts (6-second deadlines) without gating initial render.
5. Dedupe catalogue entries and update the current browse view. The existing audio DOM, playback position, queue, volume and route selection remain mounted; a restored queue is never overwritten if already active.

## Intended tradeoffs

- The first screen may initially show local music plus **previously verified cached peer content**. New peer recordings and fresh reactions appear after synchronization.
- An offline peer's cached metadata can remain discoverable; its audio is not guaranteed playable. WASP's existing source/failover rules still apply.
- The **1.8-second deadline applies only to the two initial network-peer metadata requests**, not to local catalogue loading or the entire page boot. Actual startup performance varies with D1, R2, server latency, client CPU and catalogue size.
- Some peer refreshes can take longer and may be skipped when another catalogue load is already underway; normal polling and manual refresh remain available.

## Version identity and release notification

- Running Worker reports `GET /api/version` with `version`, `label` and available deployed build `sha` (no session required). This response uses `no-store` and runs before D1 initialization, so failed music-database bindings do not hide the version.
- Main sidebar reads `/api/version` and replaces any stale baked-in version text. Admin sidebar reads `/api/admin/version` and shows the deployed commit short SHA when available.
- GitHub release notification still only reports an **available** upstream release; it does not install it. The **installed version** only changes when the appropriate Worker or Docker application is deployed and running.
- Assets use v18.9.0 cache-busting tags. Build systems should run `npm run build:docs` so a Git SHA is embedded into the Worker when available.

## Safety/compatibility

No D1/R2 migration, schema deletion, music file modification, account change or automated release installation. Cloudflare and Docker should be tested independently. The existing `wrangler.jsonc` may contain a staging Worker name; do not deploy it to a production resource without reviewing bindings, credentials and the target first.

## Regression coverage

`node --test tests/*.test.mjs` and `node tests/v18_9_0_hive_startup.test.mjs` verify cache isolation, bounded requests, deferred synchronization, version reporting, and existing playback/routing contracts. Browser integration requires a Chromium-capable environment; see the test report for actual limitations.
