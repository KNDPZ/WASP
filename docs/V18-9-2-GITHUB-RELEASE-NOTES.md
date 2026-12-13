# WASP v18.9.2 — Persistent Playback Index & Fast Folder Scans

## Highlights

- **Fast playback recovery after Docker restarts.** Restores verified cached track references before the long folder scanner begins.
- **Independent folder completion.** `/music2` and `/music3` no longer wait for a full `/music` scan to finish before their existing indexed tracks can play.
- **Incremental discovery.** Verified new music becomes playable as its files are scanned; unchanged files skip expensive metadata parsing.
- **Per-folder durable saves.** One slow or unavailable mount does not delay saving a different completed root's index.
- **Fail-safe storage checks.** Rejects arbitrary, missing, symlinked or out-of-root cached paths and keeps the optional v18.9.1 mergerfs pool guard.
- **Preserves existing data.** No changes to music files, listening history, playlists, hearts, stars, or D1 schema.

## Compatibility and deployment

- Upgrade from WASP v18.9.1.
- Docker image **must be rebuilt and container recreated** for changes to the local gateway to take effect. Publishing a GitHub Release or deploying only the Cloudflare Worker does not update the local scanner.
- No schema migration; preserves `folder-index-v183.json` as version 1, in the existing persistent `/app/.wrangler/state` volume.
- Cloudflare Workers continue to work, with updated release labels only.
- Supports existing separate mounts and the optional merged `/music` pool.

## Testing and limitations

Unit and regression tests check cache filtering, directory isolation, live-source validation, pool safety and version consistency. Live ZimaOS restart and playback timing must be verified after Docker deployment. A folder that was never successfully indexed still requires its first complete scan.

**ONE HIVE. EVERY BEAT.** 🐝
