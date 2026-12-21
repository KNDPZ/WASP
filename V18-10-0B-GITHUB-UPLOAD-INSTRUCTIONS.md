# WASP v18.10.0b — GitHub deployment

Upgrade baseline: **v18.10.0a**. This fixes the actual Chromium syntax error shown in the console.

1. Extract `WASP-v18.10.0b-GITHUB-UPDATE-ROOT-READY.zip` locally. It contains repository-root paths.
2. Upload all extracted files to the **matching folders** of `KNDPZ/WASP` on GitHub and commit.
3. Rebuild/redeploy the existing Docker image (Portainer/GitHub workflow). Preserve all Docker volumes, music mounts and D1/R2 state.
4. Verify `/api/version` returns `18.10.0b` and refresh the WASP page with Ctrl + Shift + R.
5. Confirm the browser Console no longer shows `SyntaxError` at app.js:4386 and the loading screen completes.

**Do not delete your WASP database or music.** No PowerShell scripts are required.
