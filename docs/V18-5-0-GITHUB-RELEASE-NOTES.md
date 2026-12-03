# WASP v18.5.0 — Search Performance Optimization

**Release title:** `WASP v18.5.0 — Search Performance Optimization`

## What's new

The global search bar is substantially more efficient with larger local and federated HIVE catalogues. Search input is debounced by 240 ms, while Enter and Clear respond immediately. WASP now prepares reusable song/artist search metadata per catalogue revision rather than scanning and rebuilding expensive results for every character typed.

**Performance and responsiveness**
- Cached lowercased title, multi-artist and album search text, without changing the familiar substring search.
- Removed the per-artist full-catalogue rescans from Artists/Home search.
- Cached home album groups, album search text and playlist summaries.
- Sorted Recently Added tracks only once per catalogue load; still display newest 100, progressively 20 at a time.
- Cached unfiltered Recently Added album grouping/sorting.
- Replaced double full-list sorting for Home fresh/popular cards with bounded top-K selection.
- Avoided unnecessary sidebar DOM replacement when the navigation is unchanged.
- Search timers safely cancel on navigation; input-method composition is supported.

**What hasn't changed**
- Persistent player, queue, radio and playback-routing logic
- Peer federation, Tailscale/proxy endpoints and server-side APIs
- Delist visibility/playback protection and multi-artist album grouping
- Accounts, playlists, telemetry, database schema and stored files

## Test results

**285 automated tests passed** (277 existing plus 8 new search tests). JavaScript syntax validated. The included benchmark measures local CPU-only search preparation; actual browser gains depend on device and catalogue size. A real browser test and a live deployment were not completed in the packaging environment.

## Upgrade

- **Update-only ZIP:** apply only over **v18.4.0m** source.
- **Full-source ZIP:** complete v18.5.0 source for fresh source checkout/replacement, while preserving production state and configuration.
- **No database migration** is required.
- Rebuild/redeploy Docker or Cloudflare after updating the source. Preserve storage volumes, secrets, music mounts, and Cloudflare D1/R2 bindings. Test staging before production and hard-refresh the browser after deployment.
- Check the admin sidebar reports `v18.5.0` and verify Home/Artists/Recently Added search while playing music.

**Deployment status:** source packages prepared and checked; not deployed to the live home, AWS bridge, or Cloudflare instances. No GitHub push was performed.
