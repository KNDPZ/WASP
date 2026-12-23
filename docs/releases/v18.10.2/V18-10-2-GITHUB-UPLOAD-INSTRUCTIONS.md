# Upload WASP v18.10.2 to GitHub — no PowerShell

**Prerequisite:** the currently running WASP and GitHub source match **v18.10.1**. Keep a backup of GitHub and persistent data before replacing source files.

1. Right-click `WASP-v18.10.2-GITHUB-UPDATE-ROOT-READY.zip` and choose **Extract All**.
2. Open https://github.com/KNDPZ/WASP (or your actual Portainer-connected branch). Upload the **extracted files**, keeping the exact directory paths such as `src/`, `public/`, `docs/`, `tests/`, `scripts/`. Replace old source files. Do **not** add the ZIP itself to the repository as a single file.
3. Commit, then **rebuild and redeploy** the WASP image in Portainer or the connected Cloudflare deployment. An ordinary container restart cannot update code baked into the existing image.
4. Preserve all persistent storage (D1/R2, Docker volumes, scans, music mounts, account data and profile photos). Avoid `docker compose down -v`.
5. Check `/api/version` reports `18.10.2`, then press Ctrl+Shift+R. In **Bio**, check automatic listening profile display. In **Account settings**, check bio and public visibility toggles. From **Users playlists**, click the owner's name as both a signed-in user and a guest.
6. Open `/#profile/<user-id>` as a guest. Only the configured public bio, playlists and listening sections should appear; private playlist counts must not appear.

If your deployed WASP differs from v18.10.1, **do not blindly overwrite it** with this changes-only patch. Compare your deployed revision first. The FULL zip is provided as a complete reference snapshot, not a recommended patch over an unknown server revision.
