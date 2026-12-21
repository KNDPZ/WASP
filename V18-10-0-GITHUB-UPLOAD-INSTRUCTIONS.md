# WASP v18.10.0 — GitHub Upload (no PowerShell)

**Upgrade baseline:** WASP v18.9.8c.

1. Back up the current WASP persistent Docker data and database; do not delete or recreate Docker volumes.
2. Extract `WASP-v18.10.0-GITHUB-UPDATE-ROOT-READY.zip` locally.
3. Open https://github.com/KNDPZ/WASP and use **Add file → Upload files**, uploading the extracted folders/files into their matching GitHub root paths. Preserve nested `public/`, `src/`, `scripts/`, and `tests/` paths; alternatively use the GitHub web editor to change files in their correct folders. Avoid uploading the ZIP itself as a regular repository file.
4. Commit to the branch used by your build/deployment. Verify that the build produced a new image.
5. Rebuild/redeploy WASP in Portainer; do not use "down -v", reset databases, or move your music mounts.
6. Check `/api/version` = `18.10.0` and hard refresh the webapp.
7. Sign in as a regular user to test the Bio tab and other account tabs. Profile discovery is **off by default**; opt into it to test public user search.

**Notes:** The full-source ZIP is for fresh checkout or comparison. The changes-only ZIP is intended for upgrading the exact v18.9.8c repository. Profile photos use existing MUSIC object storage; profile text and preferences use an additive D1 table created on first access. PollenForager is not modified.
