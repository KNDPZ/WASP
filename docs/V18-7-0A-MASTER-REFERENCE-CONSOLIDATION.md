# WASP v18.7.0a — Master Reference Consolidation

## What's new

**Admin → Duplicate management → Exact duplicates:**

- **Bulk consolidation** appears beside **Clear previous scan**. Check the desired duplicate groups with a previously selected Master; preview the groups, confirm, and process them one at a time.
- **Consolidate into Master** appears in each exact-duplicate group's heading beside its result count. Preview and confirm a single group.
- Both actions require an existing administrator-selected SHA-256 Master. Master selection alone never migrates references.
- On confirmation, WASP transfers **local** server and user playlist links, recent listening history, local telemetry event track IDs, cumulative play totals, hearts/likes, account reactions, and track stars to the Master.
- Existing duplicate votes collapse into one vote per identity; when someone has already rated the Master, that rating takes precedence. When a playlist already contains the Master, keep its earliest saved placement instead of inserting an extra copy.
- Local play totals are *moved*, never counted again from listening events, and old duplicate counters are set to zero. Historical event IDs and times stay unchanged.
- A new append-only `duplicate_consolidation_log` table stores source IDs, the Master, and a summary of each successful group. Re-running an already consolidated group does not duplicate plays or votes.

## Safe-operation rules

- Does not move, rename, modify, or delete any audio file or SHA-256 fingerprint. A separate Recycle Bin update will handle files later.
- No full rescan required when existing fingerprints are current.
- Reject a missing Master, changed Master, unexpected SHA group, or an active local playback session for any copy.
- Verify that the Master exists before committing. Docker folder Masters require actual-byte SHA-256 verification; upload Masters require an available storage object.
- Each group's reference changes use a single atomic database batch. In bulk mode, failed groups are skipped and reported while other eligible groups can continue.
- Only local database references are consolidated. WASP does **not** modify connected HIVE peers' playlists or telemetry databases.
- Read-only `/music` and other Docker music mounts stay read-only. Existing file-deletion restrictions remain in force.

## Upgrade and validation

Built on v18.7.0. No existing records are deleted; two additive tables are created when the feature is first used (`duplicate_consolidation_log`, and `star_votes` only if not yet present). The previous `duplicate_masters` table continues unchanged. Your stack `wasp`, service `wasp-v16`, container `wasp-v16-staging`, app database volume, and optional `/music2`–`/music4` mounts remain unchanged.

Before a large consolidation, back up the database. In staging, select a Master with playlist and listening-history references on another copy, confirm the preview totals, run individual consolidation, inspect both playlists, and then try bulk. Confirm playback still works and all duplicate MP3s remain physically in place.
