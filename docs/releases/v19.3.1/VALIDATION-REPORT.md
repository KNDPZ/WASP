# WASP v19.3.1 validation report

December 29, 2026. Local evidence only for v19.3.1.

| Run | Tests | Pass | Fail |
| --- | ---: | ---: | ---: |
| Exact v19.3.0 | 665 | 631 | 34 |
| Candidate | 672 | 638 | 34 |
| New focused tests | 7 | 7 | 0 |

Baseline ZIP SHA-256 is 11d7f15ed63b9c6a20d1a42fbd14bd1850d8ff976fd50ce6e67970c882cad8b0. Both full runs used Node 24.24.0 and the offline guard. No skips or cancellations. Same 34 failure names after removing elapsed time. Causes may differ. Release metadata assertions were updated. Initial comparison found a marquee module version mismatch. The unchanged shared marquee configuration module kept its existing asset version for compatibility.

```bash
node --test tests/v19_3_1_network.test.mjs
node --import ./scripts/v19-offline-test-guard.mjs --test --test-timeout=30000 tests/*.test.mjs
node tests/v19_3_1_tile_server.mjs
```

Focused tests cover gates, settings sharing and retry, out-of-order responses, concurrency, scoped artwork revisions, polling and overlay styles. Changed JavaScript and startup shell syntax checked. Diagnostic probe completed 12 loopback fixture requests with identity and gzip responses. No real bridge measurements performed.

## Browser reproduction

A Qt WebEngine loopback fixture used the shipped tile renderer, stylesheet, synthetic delayed images and a simulated grid. The fixture supplies dimensions for older engines and checks focus visibility and elementFromPoint at button centers. With the v19.3.0 CSS applied to the candidate renderer the mosaic returned IMG at the play location. With v19.3.1 CSS both tile controls received synthetic clicks before and after ten visible images loaded. The four clicks matched the expected playlist IDs. Peak concurrent mosaic requests were four with the switch on and six with the tab bypass in this fixture. The queue drained. This does not establish production playback, physical mouse, touch or full app behavior.

For reproduction open the printed URL and then repeat with /?wasp_network=0. Stop the fixture with Ctrl+C. Confirm real hovering, track order, audio, custom-image failure and navigation separately.

## Operational boundary

User reported v19.3.0 functional checks passed except the mosaic issue. Screenshots showed snapshot then delta, 3,054 ms load, 114.19 KB API transfer over the recorded interval, repeated settings and announcement requests, and no observed /api/tracks. These are prior observations. The interval included background traffic. No speedup or production P95 inferred. Live rollout, device matrix, delists, throttling, proxy behavior, soak and rollback remain pending.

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
