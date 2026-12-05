# WASP v18.7.0 — Master Track Management (Stage 1)

## What this adds

- An administrator-only **Make Master** button beside **Delete duplicate** under **Admin → Duplicate management → Exact duplicates**.
- Exactly one selected master per saved SHA-256 hash group. The selection persists in the existing application database (`duplicate_masters` table, created additively).
- Verification that the selected recording exists. Docker folder files are checked against the current indexed file bytes; uploaded files are checked in storage. If verification fails, the selection is not changed.
- A distinct **★ Master** indicator and server-enforced refusal to delete the selected master via the exact-duplicate, filename-duplicate, or ordinary uploaded-track deletion routes.
- Existing protections for playlist references, listening history, read-only folders, active streams and last-copy deletion remain.

## Deliberate limits of stage 1

**Make Master does not rewrite references or file contents.** Playlists, history, reactions, plays and track IDs belonging to other copies are not transferred. Protected copies remain ineligible for deletion until a future validated reference-migration stage. The recycle bin, restoration workflow, and writable-mount changes are not included.

If a selected master is moved or deleted outside WASP, a new scan and selection may be required. Do not manually remove a master expecting this selection to keep a physical file safe outside WASP.

## Deployment

Upgrade from v18.6.0 through the existing Git-managed Portainer stack. Keep `wasp-v16` / `wasp-v16-staging` and all existing volumes, environment variables and read-only music mounts. The new table is created only when the administrator first opens the duplicates views or selects a master.

Test by selecting a verified master within a group, refreshing the admin page, and confirming that the master remains marked and deletion is refused. No automatic audio deletion is performed by the new endpoint.
