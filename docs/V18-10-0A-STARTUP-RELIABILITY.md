# WASP v18.10.0a — Startup Reliability Hotfix

## What changed
- Deferred the optional social-profile browser module until the account dialog is opened. A missing or stale `public/social-profile.mjs` no longer blocks music-player initialization.
- Added a non-destructive, 45-second startup diagnostic. If startup is still pending, it displays a useful troubleshooting message rather than a silent endless loader.
- Retained the full v18.10.0 Bio and user discovery features. The account dialog now reports a recoverable error if its optional module is missing.
- Updated website, admin, mobile bridge and build identifiers to v18.10.0a.

## Notes about the error report
- Repeated `OTLP collector` span export errors were present alongside successful 200 responses to internal metadata endpoints. This does not establish the cause of the frozen browser. No observability or metadata scheduler settings were changed.
- If `/api/tracks` is still pending or failing, troubleshoot the catalogue/D1 separately. The 45-second message does not cancel legitimate lengthy catalogue fetches.

## Compatibility and deployment
- Baseline: WASP v18.10.0. Upload the changes-only ZIP contents to matching GitHub root paths, rebuild the Docker image and redeploy.
- No database migrations, music rescans, R2 changes, or data deletion are required.
- Preserve Docker volumes and music mounts.
- Verify `/api/version` returns `18.10.0a`, then hard-refresh (Ctrl+Shift+R).
- Live reproduction of the user's specific frontend failure has not been established; the hotfix addresses a verified boot fragility and improves diagnosis.
