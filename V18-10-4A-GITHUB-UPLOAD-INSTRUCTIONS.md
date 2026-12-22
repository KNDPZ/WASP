# WASP v18.10.4a — GitHub upload (no PowerShell)

**Use the UPDATE-GITHUB-ROOT-READY ZIP on an existing WASP v18.10.4 repository.**

1. Back up your working WASP image/release. Do not touch the persistent music or D1/R2 volumes.
2. Right-click `WASP-v18.10.4a-GITHUB-UPDATE-ROOT-READY.zip` in Windows File Explorer → **Extract All**.
3. In `KNDPZ/WASP`, upload the extracted files **into the same relative paths**. Replace matching files, including both `Caddyfile` and `docker/Caddyfile`, because Docker runs the latter.
4. Commit to the branch used by your Portainer build. Allow the GitHub build to finish, then **build/pull a new Docker image and redeploy**; merely restarting the old container does not apply updated static assets or Caddy configuration.
5. Preserve all current environment variables, volumes, `/music*` mounts, user accounts, scan caches, D1, R2 and PollenForager integration. Never run `docker compose down -v`.
6. Verify `http://nullsec.site:8080/api/version` returns `18.10.4a`, then hard-refresh the browser (`Ctrl+Shift+R`).
7. In F12 → Network, filter `tracks` and inspect `/api/tracks` Status, Waiting (TTFB), Content Download, Size and the Response Headers `content-encoding`. If `/api/tracks` is still very slow, provide this timing and any related Docker/Worker log errors to isolate the server path.

The **FULL** ZIP is a complete source copy for backup or a clean deployment; do not overlay it indiscriminately on a customized GitHub repository.

**This patch improves the user-visible startup and compresses eligible transport; it doesn't guarantee the complete song catalogue is downloaded faster on every server or eliminate a failing backend.**
