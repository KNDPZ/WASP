# WASP v19.1.1b — GitHub/Portainer deployment

**Exact source base:** v19.1.1a. The update ZIP is changes-only. It does not delete or overwrite user music or Docker volumes.

1. Confirm current running `/api/version` and GitHub `main` commit match the expected v19.1.1a source. If the branch has newer changes, stop and review/rebase.
2. Back up source SHA, the current Docker image, configuration and persistent volume bindings. Do not run `docker compose down -v`.
3. Extract the root-ready update ZIP into the repository root keeping folder paths, commit, push.
4. Wait for the WASP v19 GitHub validation workflow. It has known inherited failures; review the differential gate and focused tests.
5. Rebuild/redeploy through Portainer while keeping `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_FAST_HOME=0`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_SEARCH_APIS=0`, `WASP_V19_GROUP_APIS=0`.
6. Check `GET /api/version` returns `19.1.1b`; verify `/api/v19/status` still reports `legacy`.
7. Test admin `/api/admin/v19/readiness` (with and without `?probe=1`) returns the report, while guests receive 403. Copy only the JSON body, never cookies or passwords.
8. Smoke-test audio, search, playlists and profiles. Stop on any new functional regression; restore prior image/commit and original environment flags.

This release does not enable faster loading. Do not apply SQL migrations without separate database copy/restore validation.
