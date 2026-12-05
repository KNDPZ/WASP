# WASP v18.7.0 — Master Track Management

## What's new
- Added **Make Master** next to **Delete duplicate** in the Exact duplicates view.
- Persist one protected master per exact SHA-256 group in a small additive local database table.
- Reverify the chosen file before recording a master: full bytes for Docker folder tracks, storage existence for uploads.
- Display a clear Master marker and block deletion of the selected master through exact-duplicate, filename, or normal uploaded-track actions.
- Preserve all existing protected-file restrictions, playlists, listening history, hearts/stars and other track records.

## Deliberately not part of this stage
- **No reference migration**, audio moves, recycle bin, permanent removal, auto selection or Docker permission changes.
- Protected non-master files may still be ineligible for deletion due to history/playlists.

## Compatibility and rollout
- Built on v18.6.0.
- Additive `duplicate_masters` table, initialized when the duplicate-management feature is used. No existing data is erased.
- Existing Portainer stack `wasp`, service `wasp-v16`, container `wasp-v16-staging`, optional mounted music folders, and persistent volumes remain unchanged.
- Stage and verify selection, persistence after reload, reselecting a master, and deletion refusal before production.
