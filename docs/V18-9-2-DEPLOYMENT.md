# WASP v18.9.2 — Deployment and rollback

## Prerequisites

- GitHub main must contain **v18.9.1**. This release is not compatible with older uncommitted worktrees.
- Preserve your original `D:\Project\WASP\WASP-git` work, including staged edits. The update installer creates a separate worktree.
- Back up persistent Docker state `/app/.wrangler/state`, especially `folder-index-v183.json`, before rebuilding.
- Keep `/DATA/AppData/wasp/music-merged` backed by `fuse.mergerfs` and `/media/250` mounted; keep `WASP_MUSIC_POOL_REQUIRED=1` if using the guard.

## Windows patch installation

Place the update-only ZIP in `D:\Project\WASP\v.18.9.2`. Extract there and run the included `INSTALL-WASP-v18.9.2-SAFE.ps1`. The installer verifies the Git remote, committed `18.9.1` package version, a clean new worktree, and the baseline of every patched file before applying any updates. If it fails, do not force the patch.

After a successful patch and local tests, inspect `git diff`, stage the changed files, commit and push to `main`. Keep the original checkout's independent staged changes untouched.

## Docker and Cloudflare

Portainer's Git stack uses `docker-compose.yml` from GitHub. **Rebuild** `wasp-v16:staging` and recreate `wasp-v16-staging`; a plain container restart of the old image does not install new gateway code. Do not remove volumes or run `docker compose down -v`.

Cloudflare production and test Workers may follow the same branch. Their deployments are independent from Docker. Verify `/api/version` for each.

## Rollback

If the new gateway fails, return the code/image to the last known v18.9.1 release while retaining the existing `/app/.wrangler/state` named volume. The index cache format is unchanged; **do not delete it**. Restore storage bindings only if they were changed (the v18.9.2 release itself does not change any).
