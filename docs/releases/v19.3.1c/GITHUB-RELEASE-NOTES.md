# WASP v19.3.1c — Runtime and Cache Stabilization

The Docker deployment now bypasses persistent cache reads and writes for legacy tracks, playlists and user playlists by default, including revisioned requests. Existing Cloudflare cache behavior, the v19 browser delta cache, frontend bundle and ten default slides remain in place.

- Inspect Docker state storage and expired response counts under Admin → Settings → General → Storage & Diagnostics.
- Preview and reclaim eligible expired responses with the separate host maintenance tool. Deployment alone deletes no cache files.
- Optionally delay failed Docker peer API relays and scheduled catalogue checks. The admin list now distinguishes the last successful check, old checks, errors and peers awaiting a first check.
- Pin the three runtime versions reported by the operator, request a Local Explorer opt-out and rotate Docker JSON logs in the supplied stack.

Use the change package only over exact v19.3.1b. Rebuild the image and verify cache protection before cleanup. No database schema migration or forced rescan. Cleanup briefly interrupts service. The cache setting is independent of forced legacy mode. Restoring old cache behavior can resume disk growth.

Local regression results were 660 passes and the same 34 inherited failures as v19.3.1b. Live space recovery, peer recovery, OTLP reduction, load, Docker build and deployment remain unverified. See the deployment guide and validation report.
