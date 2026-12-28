# WASP v19.2.0a — GitHub upload / Portainer upgrade (no PowerShell)

1. Confirm `KNDPZ/WASP` and your Portainer-connected repository **exactly match v19.2.0 Stage 1**. If custom changes exist, preserve and reconcile them instead of overwriting.
2. Create an upgrade branch and extract `WASP-v19.2.0a-STAGE2-GITHUB-UPDATE-ROOT-READY.zip` at the repository root; alternatively use the FULL ZIP on a fresh branch. Review the changes and run test suites.
3. Verify version sync and docs generation: `node scripts/sync-version.mjs`, `node scripts/build-docs.mjs`, `node --test tests/v19_2_0a_progressive_groups.test.mjs`, and `node --test tests/*.test.mjs`. The final command inherits 34 known failures; compare names and triage blockers.
4. Commit/merge only after reviewing the release manifest and regression report. Don't assume GitHub upload automatically changes the running image unless your Portainer stack is configured that way.
5. Rebuild Portainer service to v19.2.0a but **do not add/set `WASP_V19_PROGRESSIVE_GROUPS=1` yet**. It defaults OFF. Keep existing `WASP_V19_PROGRESSIVE_BROWSE=1`, `QUERY_APIS=1`, `SEARCH_APIS=1`, `FAST_HOME=1`, `GROUP_APIS=0` if those were already validated.
6. Confirm `GET /api/v19/status`: release 19.2.0a, `progressiveBrowse.enabled=true`, `progressiveGroups.enabled=false`. Test existing Home, Playlists, playback, accounts and HIVE fallback.
7. Separately canary Stage 2 by adding `WASP_V19_PROGRESSIVE_GROUPS=1` in Portainer stack env, **redeploy without changing mounts/ports/image**. Verify `/api/v19/capabilities` includes `resources.artists=true`, `resources.albums=true` and `grouping.enabled=false`. Test `/#artists`, `/#recent/albums` and detail-link fallback in browser and network panel.
8. If any regression occurs, set `WASP_V19_PROGRESSIVE_GROUPS=0` and redeploy. Preserve production database and Docker volumes. Do not restore older DB merely to disable browser features.

**Candidate built locally; not uploaded to GitHub or deployed to production by this packaging step.**
