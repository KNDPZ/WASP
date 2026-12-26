# v19.1.1a GitHub update and safe deployment

1. **Exact source baseline required:** WASP v19.1.1; compare latest `main` SHA to this ZIP base. If newer commits exist, review and rebase instead of overwriting them.
2. Apply the changes-only ZIP preserving root relative paths, or use the full source ZIP as a backup/reference. Do **not** replace `.env`, persistent storage or music mounts.
3. Run GitHub Actions `WASP v19 release validation`. The baseline has inherited failures; run the gate and inspect actual named failures.
4. Deploy **code only** in a maintenance window with legacy flags unchanged. Check `/api/version` shows v19.1.1a; verify legacy playback.
5. Read `ACTIVATION-RUNBOOK.md`. Visit `/api/admin/v19/readiness` while logged in as admin. No secret is required in chat or scripts.
6. **Do not turn on Fast Home or apply FTS migration** until the backup, isolated DB-copy validation and rollback rehearsals in the runbook pass. This update alone does not speed the live site.
7. Emergency rollback: `WASP_V19_FORCE_LEGACY=1`, `WASP_V19_FAST_HOME=0`, redeploy configuration if needed; restore previous v19.1.1 image/commit if code itself has a problem. Preserve D1 writes.

**No automatic production edits or GitHub push were performed by ChatGPT.**
