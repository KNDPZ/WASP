# WASP v18.9.0 — Progressive Startup & HIVE Loading Optimization

**ONE HIVE. EVERY BEAT.**

## What's new

- **Faster initial usability:** HIVE peers no longer have to finish live catalogue, playlist, reaction and play-count requests before the main WASP screen appears.
- **Cache-first HIVE loading:** approved peers' existing cached metadata and playlists are displayed within a short bounded startup lookup.
- **Nonblocking synchronization:** live peer updates continue after the first screen without remounting the music player.
- **Fewer repeated lookups:** one peer registry request is reused for remote catalogue, playlist and play-stat operations per refresh pass.
- **Bounded network requests:** peer playlist fetches can no longer wait indefinitely. Offline peers retain supported cached metadata when available.
- **Correct deployed-version reporting:** browser sidebar and admin version reflect the running Worker; build commit is shown when available.
- **Numeric release versions:** v18.9.0 is the first release using major.minor.patch without letter suffixes. Subsequent fixes should use v18.9.1, v18.9.2 and so on.
- **Documentation:** updated README, startup design, tests and deployment guidance.

## Compatibility and rollout

- Preserves existing playback, queue, radio, accounts, playlists, delists, HIVE routing, D1 and R2 data.
- No new database migration, rescan, or volume reset.
- Deploy **test first**, confirm HIVE primary/secondary songs, playlists and source failover, then update the production Cloudflare Worker and separately rebuild/redeploy the Docker service.
- GitHub push or GitHub Release does **not** mean a Worker or Docker container has been deployed; check the running `/api/version` endpoint and the admin sidebar.
- Existing production and test Workers currently may follow the same branch; prevent unintentional dual deployment until branches/deploy triggers are separated.

## Validation

The Node regression suite, module syntax and patch reconstruction were checked in an isolated source environment. Real browser, deployed Worker, Docker/Tailscale network performance and production D1/R2 have **not** been validated by this package. No performance percentage is promised.
