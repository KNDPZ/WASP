# WASP v18.7.0b — Recycle Bin & Safe Duplicate Removal

## Improvements
- Added disabled-by-default administrator Recycle Bin tab with mount status and opt-in enable control.
- Added separate, persistent, Portainer-configured `/wasp-recycle` storage destination, plus optional read/write mount variables (all `ro` by default).
- Exact duplicate cleanup moves a non-Master **folder-backed** file to the recycle mount instead of permanently deleting it once the feature is enabled.
- Requires SHA-256-verified surviving Master, completed local reference consolidation, no active stream, and explicitly authorized source storage.
- Added sortable, paginated recovery table with title, artist, size, original location, deletion date, and Recover action.
- Recovery refuses to overwrite an occupied original path and schedules reindexing; externally removed recycle files are omitted from the active list.
- Added persistent mount identity protection, interrupted-operation journal, and missing-file reconciliation.

## Compatibility
- Based on v18.7.0a. No existing application data is reset.
- Keeps Stack `wasp`, service `wasp-v16`, container `wasp-v16-staging`, and existing music mounts (read-only by default).
- Additive recovery journal and settings only; no destructive database migration.
- Requires opt-in Portainer mount configuration before file movement is possible. Web uploads and peers remain outside this local file recycling feature.

## Upgrade and safety
Back up your persistent app/database state and audio before upgrading. Apply the patch over exact v18.7.0a or deploy full source. Set `WASP_RECYCLE_FOLDER` to an existing writable host directory, authorize the desired source via `WASP_RECYCLE_WRITABLE_ROOTS`, and set only that source's `MUSIC*_MOUNT_MODE=rw`. Redeploy the existing Git-managed Stack; verify mount identity and test one low-risk file first. Keep the checkbox off until you're ready.

Automated tests and package integrity are checked locally; a full, live Docker/Portainer recycle and recovery trial is still required before production use.
