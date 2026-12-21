# WASP v18.9.8 — GitHub upload (no PowerShell)

1. **Starting version: v18.9.7d.** You did not need to deploy v18.9.7e; the latter's ordering and animations are included here.
2. Download `WASP-v18.9.8-GITHUB-UPDATE-ROOT-READY.zip`, extract it locally, and upload the **files** to the matching repository paths (root, `src/`, `public/`, `tests/`, `docs/`). Do not upload the ZIP as a single file or flatten the folders.
3. Commit to the branch powering your deployment, verify any GitHub build/action succeeds, and rebuild/redeploy the current WASP image. Pushing to GitHub alone does not update a locally built ZimaOS image.
4. Keep your current Docker volumes, local D1/R2 data, music bind mounts, scanner indexes, peer config, PollenForager settings and original audio files.
5. Check `/api/version` reports `18.9.8`, then hard-refresh. Open My Playlists and confirm the first rail shifts the page, while the song drawer floats. Test playlist Settings and song-list Settings, trash modes on a **temporary playlist**, drag ordering, album-drop confirmation, and two-stage outside click closing.
6. Keep your verified WASP persistent state backup. If anything behaves unexpectedly, redeploy the previous Git commit/image with the **same** persistent volumes; do not prune volumes or delete music.

**Note:** Deleting a playlist is permanent; verify on a disposable playlist first. Live browser tests are still needed after deployment.
