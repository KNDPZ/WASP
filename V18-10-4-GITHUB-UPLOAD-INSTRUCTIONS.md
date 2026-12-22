# Upload WASP v18.10.4 to GitHub — no PowerShell

Use `WASP-v18.10.4-GITHUB-UPDATE-ROOT-READY.zip` for an existing WASP **v18.10.3** repository.

1. Back up your current Git commit and Docker data/volumes. Keep your current Portainer stack, cloud bindings and existing music mounts.
2. Use **Windows File Explorer → Extract All** on the changes-only ZIP.
3. In [KNDPZ/WASP](https://github.com/KNDPZ/WASP), place the **extracted contents** into their exact matching repository folders (`public/`, `src/`, `tests/`, etc.), replacing matching files. For multiple nested paths, GitHub Web UI may require uploading separately per folder; alternatively use GitHub Desktop (not PowerShell). **Do not upload the ZIP itself** as a single file.
4. Commit as `WASP v18.10.4 — Profile Photo Menu & Quick Navigation`.
5. Rebuild the Docker image and redeploy from the updated Git source through the existing Portainer workflow. Restarting an unchanged image cannot apply the code.
6. Preserve Docker volumes and mounts, DB bindings and PollenForager settings. Never use `docker compose down -v`.
7. Visit `/api/version` to confirm `18.10.4`, and hard-refresh WASP (Ctrl+Shift+R).
8. Test while music is playing: hover the top-right username/avatar; verify all six dropdown destinations; click/tap them; change or remove the photo from `/#profile/account` and confirm the thumbnail refreshes; log out and back in while playback continues.

If your GitHub repository is **not** at v18.10.3 or has unmerged changes, compare files first. A complete source snapshot is also available as `WASP-v18.10.4-FULL-GITHUB-ROOT-READY.zip`, but the changes-only ZIP is the recommended upgrade for a matching baseline.

**No SQL migration, PowerShell installer, or full music rescan is required.**
