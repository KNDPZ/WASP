# Upload instructions — WASP v18.10.5a

1. Start from **WASP v18.10.5**.
2. Extract `WASP-v18.10.5a-GITHUB-UPDATE-ROOT-READY.zip`.
3. Upload the extracted contents to the matching paths in your `KNDPZ/WASP` GitHub repository.
4. Commit the changes.
5. Rebuild and redeploy WASP through your normal Docker/Portainer workflow.
6. Hard-refresh the browser and verify `/api/version` reports `18.10.5a`.

This hotfix is styling-only. No database migration, PowerShell installer, or music rescan is required.
