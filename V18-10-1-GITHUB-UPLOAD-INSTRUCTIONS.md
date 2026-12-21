# Upload WASP v18.10.1 to GitHub (no PowerShell)

Use **WASP-v18.10.1-GITHUB-UPDATE-ROOT-READY.zip** when the existing GitHub source is WASP **v18.10.0c**.

1. In Windows File Explorer, right-click the ZIP and choose **Extract All**.
2. In [KNDPZ/WASP](https://github.com/KNDPZ/WASP), upload the extracted files into their exact matching directories (such as `src/`, `public/`, `tests/`, `scripts/`, `docs/`). Replace matching files. Do **not** upload the ZIP itself as one repository file.
3. Commit the update, then rebuild and redeploy the existing WASP Docker image through Portainer/GitHub. Merely restarting the old image does not pick up new source files.
4. Preserve existing D1, R2 and Docker volumes; music mounts; accounts; playlists; scanner caches; and PollenForager configuration. Do not run `docker compose down -v`.
5. Check `/api/version` returns `18.10.1`; hard-refresh (Ctrl+Shift+R). Use a signed-in normal user account to open **Account settings → Bio**.
6. Confirm *Show listening telemetry to others* is unchecked by default. Check it, expand the section dropdown, choose visible sections and save. Open the same profile as a guest through **Find users**. Disabled sections must not be exposed.
7. Listen to a new track for at least 10 seconds while signed in, and choose **Preview my listening profile**. Anonymous listening history and earlier HIVE totals do not become personal listening stats.
8. Confirm **Admin → Users** displays profile pictures. The separate new personal-listen table is created automatically; no manual SQL migration or full music rescan is needed.

If the GitHub repository is not exactly at v18.10.0c, compare the changed files against your deployed tree before applying them. The FULL zip is a complete source snapshot, not the recommended patch for an existing updated repository.
