# WASP v18.9.8b — GitHub upload (no PowerShell)

**Applies to:** existing v18.9.8a repository and the running `wasp-v16:staging` installation.

1. Back up the existing WASP state if it changed since your last backup. Do not discard persistent Docker volumes.
2. Download `WASP-v18.9.8b-GITHUB-UPDATE-ROOT-READY.zip` and extract it on your computer.
3. Open `https://github.com/KNDPZ/WASP`. Upload **each extracted file** to the matching repository folder, preserving paths. Overwrite existing files in GitHub as needed. In particular, upload the new `public/assets/playlist-loading.gif`.
4. Commit the changes to your deployment branch and confirm your build completes.
5. Rebuild/redeploy WASP using your existing Portainer/GitHub pipeline. Uploading GitHub files alone does not replace a running `wasp-v16:staging` Docker image.
6. Keep the same `/app/.wrangler/state` volume, music bind mounts, configuration and worker secrets.
7. Verify `/api/version` says `18.9.8b`, then hard-refresh the site.
8. Test saving a private/public playlist, observing the provided loading animation while the request runs; verify the owner playlist page; check gallery left and right half clicks and wheel scrolling; and inspect an artist Popular list.

**Do not install v18.9.8b changes-only over earlier than v18.9.8a.** Use the full-source ZIP if reconstructing a fresh repository. No music data or schema migration is required.
