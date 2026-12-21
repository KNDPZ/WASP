# WASP v18.9.8a — GitHub upload

**Upgrade from v18.9.8 only. No PowerShell installer.**

1. Download `WASP-v18.9.8a-GITHUB-UPDATE-ROOT-READY.zip` and extract it on your computer.
2. Upload the extracted files to their **same paths** in `KNDPZ/WASP` (preserve `public/`, `src/`, `tests/`, root). Commit.
3. Rebuild and redeploy the instance using its existing Docker/Cloudflare workflow, preserving all state volumes and music mounts.
4. Check `/api/version` returns `18.9.8a` and hard refresh the site.
5. Open **My Playlists**, click a playlist *name or non-Play portion of its cover*, confirm the song list opens and stays open. First outside click should dismiss songs; second dismisses My Playlists.

Do not delete or reset any database, mounted music directory or playlist data. This is a browser event-handling hotfix.
