# WASP v18.9.7c — Direct GitHub upload (no PowerShell)

**Baseline:** WASP v18.9.7b. Do not apply this changes-only ZIP to older versions.

1. Download and extract `WASP-v18.9.7c-GITHUB-UPDATE-ROOT-READY.zip`.
2. Upload the **contents** into the root of `KNDPZ/WASP`, preserving `public/`, `src/`, `tests/`, `docs/`, and `scripts/` paths.
3. Commit the changed files and build/redeploy the server image in Portainer.
4. Keep the current WASP state volume and all music folder mounts; do **not** delete the stack's volumes.
5. Verify `/api/version` reports `18.9.7c`, then hard refresh and check `/admin#merge`.

Using GitHub's web uploader, preserve the subfolder paths; a flattened upload into repository root will not work. A GitHub commit alone does not replace an already-running local Docker image.

This hotfix changes no music files, cache or database schema. Existing artist grouping remains reversible.
