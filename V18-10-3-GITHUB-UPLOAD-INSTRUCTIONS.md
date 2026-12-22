# Update WASP from v18.10.2 to v18.10.3 (GitHub web UI; no PowerShell)

1. Back up your current Git revision and maintain your existing persistent Docker, music, account and D1/R2 data.
2. Download **WASP-v18.10.3-GITHUB-UPDATE-ROOT-READY.zip** and use Windows File Explorer **Extract All**.
3. Go to https://github.com/KNDPZ/WASP and ensure your deployed branch contains **v18.10.2** before replacing anything. This changes-only ZIP is not for older versions.
4. Upload the **extracted files and folders**, preserving paths such as `public/app.js`, `public/social-profile.mjs`, `public/account-settings.html`, `public/style.css`, `public/admin.js`, `src/index.js`, `tests/` and `docs/`. Replace the corresponding old source files. **Do not upload the ZIP as a single file to the repository.**
5. Commit. Use the existing GitHub Actions/Portainer stack build-and-redeploy workflow; pull/rebuild the new image rather than restarting the previous image. Preserve existing `/music*` mounts, Docker volumes and database bindings.
6. Open `/api/version` and check `18.10.3`, hard-refresh the browser (`Ctrl+Shift+R`).
7. As a regular user, play a song, then log in and visit **Profile → Bio**, **Profile → Account settings → Change picture**, **Find users**, **Playlist settings**, and **Log Out**. Confirm the song is never reset, the queue is preserved, and login redirects to `/#profile`.
8. Open a public Users playlist as an anonymous visitor, click the username, and verify `/#profile/<member-id>` displays that member under **Find users**, without exposing private playlists or disabled telemetry.
9. For the new ten-slide featured default, open **Admin → Featured slides**, select the new sample, preview and save it. **Your existing custom/admin-configured slides are deliberately not overwritten.**

**No PowerShell, manual SQL migration, full rescan, or destructive volume changes.** The full-source ZIP is provided as a separate reference/backup. If your GitHub repository has newer commits than the v18.10.2 baseline, merge carefully instead of blindly replacing files.

Known testing note: 9 new focused tests and a Chromium social module smoke pass; the full Node suite has 34 failures out of 537 tests, including old modal and version expectations; keep the strict-CI limitation in mind. Staging confirmation recommended before production.
