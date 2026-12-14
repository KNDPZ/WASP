# WASP v18.9.3 — SHA-256 Playback Recovery for Moved Songs

## What's new

- **Normal full-folder scanning restored.** All registered Docker music folders scan on startup and on the regular interval, unless explicitly disabled with `WASP_MUSIC_AUTO_SCAN=0`.
- **Broken-path playback fallback.** Old path-based folder-track IDs can resolve to newly scanned, verified tracks when their saved full-file SHA-256 hashes match.
- **MP3 metadata-only changes.** Where both files have saved MP3 audio-payload hashes, identical audio can match even if ID3 tags differ.
- **Persistent historical hashes.** A new private ledger in the existing Docker-state volume preserves old identities across file moves and reboots, and can import eligible preexisting local SHA-256 fingerprints.
- **Safe streaming.** Replacements are verified in currently registered roots, respect both old and new delist policies, and support normal byte-range requests at the original URL.
- **Bounded hashing and artwork memory.** Content hashing uses sequential streams and periodic checkpoints; the v18.9.2a bounded album-art cache remains enabled.

## Compatibility / deployment

Update-only patch based on the `KNDPZ/WASP` main branch at v18.9.2a (`a45d82a`). No database schema migration or changes to Docker mounts, volumes, song files, playlists, accounts, reactions or listening history. GitHub push alone does not update the local WASP gateway: rebuild the Docker image and recreate the container while preserving its volumes.

An existing `WASP_MUSIC_AUTO_SCAN=0` environment value must be removed or changed to `1` if automatic scanning is desired.

## Limitations / verification

No historical fingerprint means no cryptographically reliable fallback for that previously lost file. Background hashing of a very large first-time library takes additional disk reading and can take hours. The previously observed RAM exhaustion on ZimaOS still warrants monitoring during rollout.

Focused regression tests cover normal scanning, bounded artwork cache, exact-hash moved-file lookup, legacy hashes, persistence through restart, non-matches, and MP3 payload matching. Live ZimaOS integration and GitHub CI are NOT verified by this package.

Release title: **WASP v18.9.3 — SHA-256 Playback Recovery for Moved Songs**
