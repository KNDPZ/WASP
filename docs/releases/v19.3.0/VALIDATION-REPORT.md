# WASP v19.3.0 validation report

## Local evidence, December 28, 2026

Node 24.24.0, SQLite in memory, identical offline guard and timeouts on both versions. No internet-dependent integration results inferred. Existing release-pinned checks updated to match the new version. An initial extra source-pattern failure was resolved by preserving the original option order.

| Run | Tests | Pass | Fail |
|---|---:|---:|---:|
| Exact v19.2.1 full ZIP | 657 | 623 | 34 |
| v19.3.0 full | 665 | 631 | 34 |
| New focused suite | 8 | 8 | 0 |

The failure names match exactly after removing timing. This does not prove every cause is identical. No skipped or cancelled tests in the final run.

```bash
node --test tests/v19_3_0_delta.test.mjs
node --import ./scripts/v19-offline-test-guard.mjs --test --test-timeout=30000 tests/*.test.mjs
```

Focused coverage includes flags, old client and disabled server, mutations with and without revision change, removals, order, login/logout, hidden artist, malformed base, checksum rejection, exclusions, invalid cursors, denied storage, quota and offline rejection. Storage faults were simulated. Changed JS syntax and Docker startup shell syntax checked.

A local Qt WebEngine 5.15.2 (Chromium 83) loopback smoke test used the real Fast Home and delta modules against the Worker fixture. Observed cold snapshot, validated reload, delta after deleting song-69 and updating song-68 to 800 plays, fresh snapshot after hiding Artist 3, reset snapshot, 32 pages plus one scope marker after 35 requests, and plain response after disabling. This exercised IndexedDB in a small harness. Full UI, current Chrome and real devices remain pending. The included alternative Playwright script could not launch the missing Chromium executable.

Synthetic bootstrap fixture with 12 tracks and one playlist measured uncompressed response bodies of 2,792 bytes for plain JSON, 2,964 for snapshot, 181 for validated and 610 for one play-count update. The warm base header value added 546 bytes. This excludes framing and compression. It does not measure end-to-end savings or reduce the server page query.

## Live evidence boundary

Only v19.2.1 was reported deployed. The user reported preserved counts including 150,043 local tracks, six ready shards, 3,212 indexed remote rows, and successful browser checks. Five search requests returned bounded, unique IDs with measured HIVE latency 22.76–100.72 ms. Peer eligibility and health discrepancies remain in the ledger. No v19.3.0 live, Portainer, production permission, rollback, sustained load or P95 results.

## Inherited failing test names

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
