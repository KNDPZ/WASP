# WASP v18.9.8 — cumulative GitHub patch from v18.9.7d

**You do not need to install v18.9.7e.** All ordering and panel animations from that unpublished follow-up are included in this release.

Extract the update ZIP. Copy/upload its **contents** to matching paths in `KNDPZ/WASP` based on v18.9.7d and commit. Preserve `src/`, `public/`, `tests/`, `docs/` directory structure and existing unmodified files. Do **not** upload the ZIP as one repository file. Rebuild and redeploy the image used by your ZimaOS installation. Do not reset volumes, delete local state, music files or database.

If the repo has independently changed since v18.9.7d, review differences before applying. The patch manifest lists each changed/new file. Confirm `/api/version` returns `18.9.8`, then hard-refresh the browser.

See `V18-9-8-GITHUB-UPLOAD-INSTRUCTIONS.md` and `V18-9-8-GITHUB-RELEASE-NOTES.md`.
