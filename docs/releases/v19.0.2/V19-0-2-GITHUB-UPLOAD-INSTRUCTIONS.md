# WASP v19.0.2 — GitHub/source and staging instructions

1. Confirm the repo source corresponds exactly to **v19.0.1**. Reconcile any newer GitHub commits before uploading; never replace newer working code with a patch from an older base.
2. Preserve the previous Git SHA, deployed Docker image, Docker stack environment, persistent volumes and music mount paths. Back up your database and artist/playlist data as applicable.
3. Extract the v19.0.2 changes-only ZIP at the root of the checked-out repo, preserving paths, then `git diff` and verify no accidental generated-file deletions.
4. Run `node --test tests/v19_0_0_performance.test.mjs tests/v19_0_1_catalogue.test.mjs tests/v19_0_2_indexes.test.mjs` and `node scripts/check-v19-regressions.mjs`. Run the GitHub validation workflow and do not ignore its failures.
5. Do **not** run SQL migration automatically on production. Use the SQL file `scripts/v19_0_2_index_migration.sql` only in a backed-up isolated D1/SQLite staging copy. Observe rows-read/written, build time and CPU before considering a live migration.
6. Leave `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_QUERY_APIS=0`, `WASP_V19_GROUP_APIS=0` on production. To test experimental grouped APIs on staging **after index migration and D1 budget verification**, set the first to `0` and both others to `1`.
7. Rebuild/stage with the existing Portainer/GitHub workflow; manually verify scan cache, playback, peers, profiles, delists and rollback before any live change.
8. No automatic schema change, music scan, or changed full catalogue API is included in this patch. **Never use `docker compose down -v`**.

If the flags are left disabled, switching back to the v19.0.1 image/commit restores the previous app code. Optional additive indexes remain until an independently reviewed D1 cleanup; do not restore live database snapshots without assessing lost account/playlist activity.
