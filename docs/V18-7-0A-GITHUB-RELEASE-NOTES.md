# WASP v18.7.0a — Master Reference Consolidation

## Added
- Individual **Consolidate into Master** button beside each exact-duplicate group result.
- **Bulk consolidation** beside **Clear previous scan**, with per-group checkboxes, preflight preview, confirmation, and progress results.
- Transfer of local playlist references, historical listening IDs, play counters, hearts, reactions, and stars to the selected SHA-256 Master.
- Idempotent, transactional, group-by-group reference migration and additive audit log.
- Active-playback and Master-byte verification safeguards.

## Preserved
- Existing **Make Master** and **Delete duplicate** controls.
- All original audio files, exact-copy fingerprints, Docker read-only mounts and deletion restrictions.
- Portainer Stack `wasp`, service `wasp-v16`, container `wasp-v16-staging`, optional music-mount variables, and all app volumes.
- Other peers' data and listening history (not rewritten).

## Compatibility and verification
- Upgrade baseline: exact v18.7.0.
- No destructive database migration. Additive audit table only; star_votes created if missing.
- The preview does not modify database references.
- Live browser and production HIVE deployment verification still recommended.
