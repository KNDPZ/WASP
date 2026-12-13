# WASP v18.9.0 — Deployment checklist (Windows / Cloudflare / Docker)

## Your confirmed folders

- Project root: `D:\Project\WASP`
- Downloads **for this version only**: `D:\Project\WASP\v.18.9.0`
- Git checkout used to push: `D:\Project\WASP\WASP-git`
- New versions follow `D:\Project\WASP\v.<version>`; Git checkout remains fixed.

## Apply from the exact GitHub HEAD snapshot (commit 96fe44e)

This release patch is generated **directly from the uploaded `WASP-current-HEAD.zip` archive for Git commit `96fe44e`**, not from the earlier reconstructed 18.8.0d/18.8.0e ZIPs. The archive already included the Quick Facts Week/Month/Year/All time feature. It did not yet consistently advance package or runtime version labels.

Your original `WASP-git` checkout has uncommitted partial release changes and a staged `src/build-commit.js`. **Do not reset, clean, overwrite, or commit there.** Use the new isolated Git worktree procedure bundled as `DEPLOY-v18.9.0-SAFE.ps1` to apply, run release tests and review the patch without changing that checkout. After review, commit/push from that isolated directory using the separate instructions below.

The patch deliberately leaves `src/build-commit.js` unchanged. On Cloudflare builds, `npm run build:docs` may update that build SHA file automatically in the build directory.

**Do not commit files containing real passwords/tokens.** The uploaded HEAD archive contains a tracked `.env` with nonempty assignments; the distributable full-source ZIP excludes it, but a Git worktree created from the original repository will still contain tracked `.env` until it is separately cleaned up.

## Cloudflare deployments

- `wasp.playy.online` — production Cloudflare Worker, follows its configured deployment pipeline.
- `wasp-test.kirbynephidepaz.workers.dev` — intended testing Worker, reported to follow the current production repo; check its branch and Worker name before pushing.
- Review each Cloudflare Build trigger, target branch, D1 `DB` and R2 `MUSIC` bindings. **The bundled Wrangler configuration includes an older staging worker name.** Never blindly run `wrangler deploy` against production or test.
- To check actual deployment after Cloudflare finishes: `https://wasp.playy.online/api/version` and `https://wasp-test.kirbynephidepaz.workers.dev/api/version`. Each should report `18.9.0` when running the new Worker.
- GitHub Release publication alone does not perform deployment. Use Worker build history, deploy hooks or the approved deployment process for that target.

## Docker deployment

- Production: `s1.playy.online` (separately deployed). A GitHub push does not automatically replace the running Docker image unless you explicitly configured it.
- In Portainer, pull the approved Git commit/build and **rebuild + redeploy** the stack using its current config. Preserve volumes, storage mounts and environment. Do not use `docker compose down -v`.
- Verify `https://s1.playy.online/api/version` and the admin label after deployment.

## Functional acceptance checks

1. Browser startup shows the first usable view without waiting for live peer playlists/reactions/play counts.
2. From Home, confirm local music works immediately; a cached primary-peer catalogue appears when an approved cached snapshot exists.
3. Confirm fresh HIVE peer songs/playlists appear after background synchronization; unavailable peers do not freeze the spinner.
4. Start playback, navigate between views, and wait for HIVE refresh; playback position, queue, repeat and volume must not reset.
5. Test a real peer behind your Tailscale/AWS relay, not just a mocked fixture.
6. `/api/version` and Admin installed version must match the actual Worker/Container. GitHub release notifications may still say newer version until that deployment updates.
7. Confirm no new D1 migrations are run, no music files removed, and no filesystem paths/secrets changed.

## Rollback

Return the Worker/container to the last verified release/source revision. Back up production configuration and persistent data before deployment. Do not delete music files, database or Docker volumes. Staged deployments may point to different data; a rollback must retain each environment's existing bindings and secrets.
