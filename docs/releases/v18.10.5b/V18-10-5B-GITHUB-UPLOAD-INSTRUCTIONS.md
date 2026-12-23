# WASP v18.10.5b — Direct GitHub Upload (no PowerShell)

1. Confirm the WASP repository is currently based on v18.10.5a.
2. Extract `WASP-v18.10.5b-GITHUB-UPDATE-ROOT-READY.zip` in Windows File Explorer.
3. In `KNDPZ/WASP`, upload the extracted files to their corresponding paths in the existing `public/`, `src/`, `tests/`, `docs/` directories and repository root (`package.json`). Replace matching files. Do not upload the ZIP itself as a single file.
4. Commit the changes and rebuild/redeploy the existing Docker image through Portainer. Retain all existing mounts and data volumes.
5. Check `/api/version` returns `18.10.5b`, then hard-refresh to clear cached CSS.
6. Resize your browser to minimum width and verify that black background + green logs fill the screen, no horizontal scanlines appear and the original animated loader stays above the log entries.

No PowerShell installer, database migration, or music rescan is required. Because the repository has already undergone housekeeping, documentation is placed in `docs/releases/v18.10.5b/`, not loose in the GitHub root.
