# WASP v18.9.3 — Full Music Scanning & Content-Hash Playback Fallback

## Behavior

WASP scans ALL registered Docker music folders normally at startup and on the configured interval (default: five minutes). `/music`, `/music2`, `/music3`, `/music4` and any other registered read-only root remain separately mounted and are not renamed or altered.

When a browser, playlist or mobile client requests an obsolete path-derived `/audio/folder-...` track ID, the Docker gateway checks the saved full-file SHA-256 identity against *currently scanned, verified* files and serves matching audio at the original URL. Old playlists and reaction IDs are not rewritten. A file with a different title but identical bytes may match; identical title, filename or size alone will NEVER cause a fallback. When both historical and newly scanned MP3s have valid audio-payload fingerprints, WASP can also match the same MP3 audio with different ID3 metadata.

The destination must pass root containment, regular-file, mount and delisting checks. The gateway checks delisting for both the requested ID and the replacement. The original file is never moved, changed, copied or deleted. HTTP Range responses and seek behavior are preserved.

## How content hashes are retained

`/app/.wrangler/state/content-hash-fallback-v1893.json` stores a private, persistent history of verified SHA-256 fingerprints, keyed by the old track IDs. This data is *separate* from `folder-index-v183.json`. Disappeared paths retain their recorded hashes. Existing SHA-256 fingerprints in the local Worker's `file_fingerprints` table are imported as history on startup, when available. The new indexer streams one file at a time with low memory use, checkpointing as it works, and skips files that were already hashed with the same size/mtime. Full-file hashes can take a long time to build for a large library, and only fully hashed candidate tracks participate in redirects.

## Crucial migration limitation

A moved or previously deleted file for which WASP **never recorded a content fingerprint** cannot be proven identical to a new file by content hash. If both IDs were already hashed by a previous SHA-256 scan, fallback may work immediately after the history import. Otherwise fallback becomes available only for files hashed while they still existed at their old locations. The scanner does not invent matches from titles, artist names or file size.

The new ledger does not change or replace the database's existing administrator-facing SHA-256 duplicate scanning; the admin fingerprint reset can clear the database fingerprints, but won't silently delete the gateway's separate historical fallback ledger. You can back it up with the rest of the local-state volume.

## Scanner settings and stability

- Automatic scans: enabled by default. `MUSIC_SCAN_INTERVAL=300` means every five minutes, as previously.
- Emergency override only: `WASP_MUSIC_AUTO_SCAN=0` disables automatic startup/periodic scans, but manual folder Refresh remains available. Set to `1` or remove it to scan as usual.
- Embedded artwork remains bounded by `WASP_COVER_CACHE_MB` (128 MB default). Full-file content hashing is sequential; it pauses between files while a metadata scan is running. Hash progress is periodically logged.
- No schema migration, no new mounted directories, no changes to mergerfs, music, playlists or saved user interactions.

## Validation on Docker

1. Rebuild the Docker image from the v18.9.3 commit, keeping all Docker volumes and music mounts. A plain restart does not install the code.
2. `sudo docker logs --since 10m wasp-v16-staging 2>&1 | grep -E 'v18.9.3 music scanner|WASP SHA-256 fallback'`
3. Watch the normal per-root Music Folders progress and the background hashing logs; do not conclude a fallback can work until both source and replacement identities have a recorded hash.
4. Test a previously hashed song moved to another registered music folder. Request its old audio URL, and verify HTTP 200 or 206 with `x-wasp-hash-fallback: sha256`.
5. Verify a different recording with the same name is not substituted. Retest music playback and seeking.
6. Monitor memory with `sudo docker stats wasp-v16-staging` during the first full scans. The server has previously shown severe memory pressure; the bound artwork cache reduces a major risk but does not guarantee a full library reindex can never exhaust available RAM.

## Rollback

Rebuild the last known-working Docker image or its immutable Git commit. Preserve the volume at `/app/.wrangler/state`, including `folder-index-v183.json`, `content-hash-fallback-v1893.json` and the D1 state. Older releases ignore the new hash ledger. Never use `docker compose down -v`.
