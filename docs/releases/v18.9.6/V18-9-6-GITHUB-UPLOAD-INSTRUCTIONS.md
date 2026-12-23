# WASP v18.9.6 — GitHub direct upload (no PowerShell)

**This is a changes-only source package**, based on the current `KNDPZ/WASP` `main` package version v18.9.5c. It is NOT a standalone Docker image and is not meant to be deployed as a separate Portainer stack.

1. Open `WASP-v18.9.6-GITHUB-UPDATE-ROOT-READY.zip` and **extract** it to a local folder. Do not upload the ZIP itself.
2. Go to your WASP GitHub repository (the main branch you actually deploy), choose **Add file → Upload files**.
3. Drag the extracted source **files and nested directories** into GitHub, preserving paths like `src/index.js`, `public/app.js`, `docker/write-dev-vars.mjs`. Confirm that the uploaded paths are at the repository root, **not** inside an extra `WASP-v18.9.6` directory.
4. Check the changed file list, commit, and let GitHub build your Docker/Worker package. If GitHub's web uploader does not preserve nested folder paths or reports duplicate-file conflicts, use GitHub's in-browser file editor on the individual modified files instead; do not flatten the directory structure.
5. Docker Portainer: preserve existing volumes and add `BIOSCRAPPER_API_KEY` as an environment variable (its value should NOT be uploaded into GitHub). Optionally set `BIOSCRAPPER_URL`. Redeploy/rebuild the existing WASP stack using the updated commit. Cloudflare: configure the API key as a Worker secret and use an HTTPS-reachable BioScrapper origin.
6. Verify `https://YOUR-WASP/api/version` reports `18.9.6`, then open `/admin#artistbio` to activate and test the connector. BioScrapper is disabled by default and WASP should behave exactly as before until activated.

**Before you upload:** This update targets v18.9.5c exactly. Do not overwrite unrelated newer changes or mix it into an older branch without reviewing differences. Back up the current stable commit.

**No songs, images, database tables, playlists, server state, or persistent volumes are deleted.**
