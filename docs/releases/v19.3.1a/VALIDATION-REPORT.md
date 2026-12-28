# WASP v19.3.1a validation report

December 29, 2026. Local candidate testing on Node 24.24.0. The starting point was the original v19.3.1 full ZIP (SHA-256 3c565553b85bc21da7ac44672999138f9271ea48b5b29c36cc307af96a2c007f) with the subsequent CI diagnostic script. Both baseline and hotfix used the same offline regression gate. The deployed GitHub tree was not independently retrieved.

| Run | Tests | Passed | Failed |
| --- | ---: | ---: | ---: |
| v19.3.1 plus CI diagnostic | 672 | 638 | 34 |
| v19.3.1a | 682 | 648 | 34 |
| Hotfix focused | 10 | 10 | 0 |
| Critical workflow selection | 83 | 83 | 0 |

No skipped, cancelled or newly named failures in the full run. Existing tests with release-specific labels were synchronized. The direct-route assertion follows the new diagnostic fallback helper. No additions to the known failures file. Matching names alone cannot establish identical causes.

## Evidence

- The production startup and legacy functions ran in a Node VM with simulated routes, responses and browser dependencies. The actual 4,500 ms abort controller and 200 ms pause were exercised against a deliberately stalled mock fetch. The second attempt succeeded with zero requests to /api/tracks. This took approximately 4.71 s under the fixture.
- Two simulated timeouts caused one local tracks request, one local playlists request and one live peer synchronization in the unchanged fixture. A changed policy forced fresh reads. Tests also cover permanent denial, long queues, navigation during startup, off and tab bypass, account/revision/expiry conditions and diagnostic bounds.
- Reran the Qt WebEngine playlist fixture. Both controls received clicks before and after all ten visible images loaded. Maximum four managed mosaic requests. Default slideshow and playlist stylesheet compared byte-for-byte against the previous ZIP.
- 100,000 synthetic rows in each index and search fixture. Artist and album comparison matched 100 groups each. Search returned 1,000 matches. Changed JS syntax, Docker startup syntax and version/doc generation checked.
- Verified archive integrity and byte-for-byte equivalence of the update applied to the original full source. No schema changes.

## Reproduce from root

```bash
node --import ./scripts/v19-offline-test-guard.mjs --test tests/v19_3_1a_resilience.test.mjs
node scripts/check-v19-regressions.mjs
node scripts/v19_0_2_shadow_fixture.mjs 100000
node scripts/v19_1_0_search_fixture.mjs 100000
```

## Limits

The v19.3.1 control capture had a 4,509 ms capabilities entry, no recorded transfer for it, and two full catalogue requests. No proof of the triggering cause or whether navigation occurred. Different observation durations and network conditions prevent an attribution of speedup. No live v19.3.1a GitHub Actions, deployment, P95, production account/delist tests, soak or rollback verified.

## Inherited failures

- 18.5.0d version and Portainer stack identity stay consistent
- 18.6 release preserves Portainer mounts and updates public/admin version
- 18.8 version metadata, public cache keys and Portainer identity are consistent
- Bio auto-loads owner telemetry, preference panels live in Account settings, guest route remains public
- Build script synchronizes Worker, sidebar, and asset cache versions
- Extreme or malformed speeds are safely normalized
- Featured sample retains HIVE seven-slide ordering and CTA links
- Recent refresh is independent of player and supports spinner through background loads
- WASP release metadata and existing Portainer identity are retained
- account modal offers bio, find users, account and combined connection tabs
- browser integrates uncapped release selection and album-detail fallback
- correct hotfix version and cache-busted playlist module
- guest navigation hides owned playlists and account settings on mobile and desktop
- guests can open Find Users without the account sign-in gate
- hotfix upgrade declares 18.9.8c and includes user supplied spinner unchanged
- installed release comes from the running Worker and uses numeric versioning
- legend and cache-busted asset version mention the updated heatmap behavior
- public cache-busting versions match the release
- relative scale is applied to days in the rendered heatmap
- release and deployment identity changed only in version
- release is cumulatively based on 18.9.8b and has synced asset versions
- release is directly based on 18.9.7d but includes 7e reorder and animation functionality
- release labels and docs are updated to v18.9.2
- release marquee displays the current version and its release title
- running Worker version endpoint works without D1 or R2 bindings
- scanner resumes cached playback before serving requests and completes roots independently
- small visual-only release updates version, CSS and JS cache-busting
- social profile is loaded lazily; main module has no static dependency
- standalone boot watchdog explains stalled startup without erasing loading state
- tests/v14_0_2_refresh_crons_peerplays.test.mjs
- the repaired app and top-level asset use the current release label
- v18.1.2 auth, action history excludes secrets, clear is admin-only and audit records clearing
- v18.5 browser integrates debounced search, index invalidation and persistent player
- v18.8.0c release identity is consistent with unchanged Docker service and ports
