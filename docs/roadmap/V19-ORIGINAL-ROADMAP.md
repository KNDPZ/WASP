# WASP v19 — Fast Catalogue Architecture

**Status:** Proposed plan; no code or deployment performed.
**Baseline:** WASP v18.10.5c (the last source baseline discussed; verify deployed SHA before development).
**Goal:** Spotify/Navidrome-style fast and responsive browsing, while retaining WASP's existing player, HIVE federation, profile/privacy policy, delisting, scanner stability, and compatibility with legacy peers and Android clients.
**Grounding:** The user's startup diagnostic remained in loading state at 00:59 and had decoded 43.8 MB of `/api/tracks`. Navidrome's uploaded code demonstrates page-driven database queries, server-side search, separate playback, and independent scanner.

## Non-negotiable deployment policy

Every version is built and tested as if it will reach production. No deployment without: (1) clean baseline identification; (2) reproducible CI tests; (3) integration test on a production-like isolated Docker/Worker environment; (4) real-browser UI/end-to-end tests; (5) stress/soak and resource measurements appropriate to the change; (6) backup/recovery rehearsal for stateful changes; (7) exact release manifest and rollback path; (8) user approval for production rollout. Feature flags default off for experimental paths, allowing a runtime fallback. A green test suite reduces risk but does not guarantee zero live incidents.

## Release roadmap

| Version | Scope | Deployment-safe rule | Must-pass release-specific test |
|---|---|---|---|
| **v19.0.0 — Performance Baseline & Safety Switches** | Instrument time-to-usable, `/api/tracks` TTFB, transfer/decode/parse/index time, API error rates, cache misses, bridge latency, scan state; create server/config feature flags and runtime fallback. | Keep all existing API behavior and existing startup path; diagnostics do not log credentials, user data, or query parameters. | Baseline load reproducible through LAN and nullsec.site, with instrumentation off/on parity, zero additional database reads of consequence, and no change to audio/session. |
| **v19.0.1 — Additive Query APIs** | Add bounded `/api/bootstrap`, paged track/album/artist/playlist queries, search capability endpoint, stable IDs/cursors and revision/policy tokens. Preserve `/api/tracks` untouched. | APIs unused by the production UI; read-only queries, indexed with budgeted reads and no forced scan. | Compare API results to legacy catalogue for completeness, filter semantics, ordering, pagination, duplicates, and ID consistency across 50k/100k-track fixtures. |
| **v19.0.2 — Shadow Validation & Indexing** | Build queryable indexes/materialized summaries on normal catalogue changes; run shadow comparisons and capture discrepancies without changing rendered UI. | No extra full-library scan or synchronous startup rebuild; incremental, throttled index updates; feature flag off. | Diff new vs legacy across local + peers, policy deletes, duplicate names, offline peers, restart, quotas and crash recovery. |
| **v19.1.0 — Fast Search Behind Flag** | Implement server-side search for tracks/artists/albums, bounded results and debounce/cancel. | Legacy search remains available via feature flag and fallback. | Search works with legacy full-catalogue load deliberately disabled; guest delists and authenticated results are consistent, including unusual Unicode and rapid typing. |
| **v19.1.1 — Fast Home & Player Readiness** | Fetch small initial Home/featured/recent/popular payload; show actual working UI and initialize player without waiting for global catalogue; optional requests deferred. | Do not mark ready until displayed content and player work. Retain legacy boot path if new API fails. | E2E first-visit and returning user, queue/play/pause/seek during background work, login/logout, connection failures and restart. Measure P50/P95 rather than rely on cosmetic loader timing. |
| **v19.2.0 — Progressive Browse & Detail Pages** | Virtualized/paged track, album, artist, playlist views, load-more and stable sorting; detail fetch on demand. | Existing routes/playlist IDs/public links preserved. No missing tracks masquerading as full list. | Large playlists, 100k-song catalogues, scroll position, albums reconstruct, playlist edits, navigation while playing and browser memory bounded. |
| **v19.2.1 — Federated HIVE Fast Index** | Index peer snapshots incrementally, dedupe origin-specific IDs, query local and peers with timeouts; offline peers non-blocking. | No HIVE protocol break; expose stale/offline status accurately and enforce local delists. | Peer A/B disagreement, offline/reconnecting peers, rejected and restricted records, duplicate titles, 1k+ peer tracks, 100k combined and no blocking local playback. |
| **v19.3.0 — Revision-Aware Browser Caching** | Optionally cache bounded metadata in IndexedDB; delta sync for add/update/delete/tombstone; isolation by origin/account/policy revision; graceful private mode/storage quota fallback. | Never trust client cache for authorization; revocations/takedowns override caches immediately; retain legacy fallback. | Upgrade/downgrade, logout, delist revocation, corrupt cache, browser quota, storage eviction, cache/schema versions, offline+online recovery. |
| **v19.3.1 — Artwork, Bridge & Stability Polish** | Bounded image fetching, measured compression/proxy tuning, optional immutable revisioned snapshot cache away from boot drive, optional next-track pre-resolution; finalize diagnostics and docs. | No scanner scheduling change; no memory bloat or cache amplification; bridge changes only after measured bottleneck. | Compare LAN vs nullsec.site, network throttling, slow mobile, memory/CPU/IO soak, stream continuity, Chrome/Firefox/Safari as possible. |

Version numbers are proposed. Use patch releases (e.g. 19.1.1a) only for targeted hotfixes. Avoid bundling unrelated monetization or profile functionality into v19.

## Testing gates for EVERY version

**G0 — Baseline and backup:** Confirm Git SHA, current version labels, git clean status, production compatibility requirements, published release artifacts; snapshot/export mutable metadata and record restoration procedure; preserve music mounts unchanged. Never test destructive D1 restore against the live database. Existing failing tests (34 previously observed) must be triaged; zero unresolved critical failures and zero new unexplained failures.

**G1 — Static checks and unit tests:** JavaScript/TypeScript syntax, schema/SQL linting, CI tests, dependency integrity, version string checks, no secrets committed, zip layout and reproducible build. Require 100% pass of release-specific tests, including all critical regression suites. Known unrelated failures need explicit written classification rather than being treated as passes.

**G2 — API contract and database tests:** Legacy endpoints keep exact behavior; authorization, delist policy, reactions, ratings, profiles, playlist ownership; cursor stability, empty states, malformed input, Unicode, 429/5xx handling; isolated D1/local data-store tests and query budgets. Backward compatible with older app, peers and Android.

**G3 — End-to-end browsers:** Desktop and smallest mobile width, guest/logged-in/admin, public/private/creator profiles; player persists across navigation, login/logout, playlist add/remove, queue/seek/pause; no half-ready UI; Live Boot Diagnostics reflect true readiness.

**G4 — Scale and failure simulation:** Synthetic 50k/100k tracks (larger if real combined HIVE catalogue exceeds), 329+ playlists, 1.4k+ peer songs, multiple peers online/offline; load test at 1, 10, 25, 50, 100 concurrent clients with sustainable and burst behavior. Network 1–5 Mbps, 100–300 ms RTT, dropped connections, partial JSON, proxy reset. Measure P50/P95 latency, request rate, memory, CPU, DB rows-read, event-loop delay and errors against previous release.

**G5 — Storage and scanner stability:** Cold and warm Docker restart, 4 mounts, restored folder-index cache, unchanged music paths should not trigger rescans; no OOM, boot-volume growth, D1 rows-read exhaustion, uncontrolled retries, duplicate indexing, or loss of music references. Test update while music actively plays.

**G6 — Rollback rehearsal:** Keep deployable previous image/commit plus data backup and a server-side kill switch for each new feature. Prove old code reads schema after new release. If a migration is required, use additive expand/contract only; destructive schema cleanup is out of scope for v19. Record recovery steps for Docker, AWS reverse proxy and Cloudflare independently.

**G7 — Production post-deploy checks:** Verify build SHA/version, health, first-song playback, real search, 10 local/peer samples, playlists/profiles, delists, public guest access, admin, Android legacy compatibility, 10–30-minute soak and 24-hour observation. New feature enablement staged (admin/test first → small traffic/feature-flag cohort → general) when the host supports it. Revert promptly on errors, increased P95, scanner activity or abnormal resource use.

## Performance criteria

Prior to rollout, publish a reproducible benchmark (LAN and nullsec.site, first and returning session) against v18.10.5c. The log currently shows 59 seconds and 43.8 MB decoded while still pending. **Targets, not guarantees**: first usable Home P95 ≤ 5 s on healthy broadband after v19.1.1; returning session P95 ≤ 3 s with valid cache after v19.3.0; typical search P95 ≤ 1 s once v19.1.0 is active; initial HTML/JS payload and transferred bytes should decline materially; no new critical errors. If tests show the target cannot be met because of bridge conditions, record the bottleneck rather than falsifying readiness.

Production rollback trigger examples: any security/delist bypass; any music or profile data loss; startup hard failure; sustained 5xx above accepted baseline; uncontrolled scanner activity; significant crash/memory/DB quota regression. Roll back app/flag first; do **not** casually restore the live database because point-in-time recovery rewinds intervening writes.

## Deployment model

- Local build and isolated replica with synthetic/anonymized database fixtures first; do not connect tests to live writable music/data. Reuse read-only music mounts only if necessary and disable scans in replica.
- Release ZIPs: complete-source and exact-base changes-only; consistent package/app/admin version labels; SHA256 manifest; copy-ready GitHub release title and notes; validated Docker/Worker build; no PowerShell requirement by default.
- Maintain legacy full-catalogue endpoint and legacy UI fallback through v19 until acceptance criteria are met on both deployment paths and older clients.
- Cloudflare Worker gradual deployments are available where applicable, but Docker behind AWS/Tailscale needs its own traffic-switch or feature-flag strategy; do not assume Cloudflare rollout controls the home instance. Worker code rollback does not roll back D1 schemas/state. Versioned assets/version affinity matter for split traffic deployments.
- Prefer the home music drive or dedicated non-boot volume for any new persistent caches; track per-cache storage budget and cleanup policy.

## Items explicitly out of scope

Monetization/paid playlist limits, PollenForager changes, WASP Mobile updates, library rescans, remounting music paths, full SPA rewrite, replacing Docker/Cloudflare backend, altering HIVE protocol without compatibility support, deleting old endpoint or removing Live Boot Diagnostics.

## Milestone acceptance

- **M1 (v19.0.2):** reliable API parity and performance evidence while all production UI remains legacy.
- **M2 (v19.1.1):** fully usable Home/search/play without downloading full catalogue on first visit.
- **M3 (v19.2.1):** large catalogue and HIVE peers usable through progressive APIs.
- **M4 (v19.3.1):** verified fast returning startup, bounded resource usage and tested operational rollback.

**No coding, no deployment, and no claim of production safety until release-by-release gates are executed.**
