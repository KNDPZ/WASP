# WASP v18.10.5c — GitHub Upload Instructions

**Target:** `https://github.com/KNDPZ/WASP` → `main` branch, based on v18.10.5b.

## Changes-only update (recommended)

1. Download `WASP-v18.10.5c-GITHUB-UPDATE-ROOT-READY.zip`.
2. Extract it to its own folder. Do **not** upload the ZIP itself as one GitHub file.
3. Update the matching project-relative paths in the existing repository. Use GitHub Desktop or Git to commit the extracted files while preserving all unrelated current files. The package retains `docs/releases/` rather than returning release notes to the repository root.
4. Commit with `fix: responsive search and guest profile routing (v18.10.5c)`.
5. Rebuild/redeploy the WASP container as usual. A `git pull` alone will not replace a running Docker image.
6. Hard-refresh the browser. Check `/api/version` (or the version label in the admin sidebar), then verify guest and logged-in routes.

## Smoke-test checklist

- At roughly 320–500px browser width, the header search bar remains usable with Sign In, a short username and a long username.
- Guest: main sidebar has no **Profile** or **My playlists** item.
- Guest: manually navigating to `/#profile`, `/#profile/account`, `/#profile/connections`, `/#user/private` returns to `/#home`.
- Guest: clicking the creator of a public playlist still opens `/#profile/<user-id>` with **Find users** as the only profile subtab.
- Signed in: Profile sidebar and all profile tabs remain; profile, account and playlist routes work.
- Log out on a private route: page goes Home without interrupting audio playback, to the extent the current stream remains authorized.

No PowerShell installer, schema migration, or scanner configuration change is part of this update. Rebuilding a container can still run its normal cache checks; this patch does not request a full music rescan.

### Test note

34 historical tests fail on both the unchanged v18.10.5b base and v18.10.5c. These are not new regressions, but they should not be described as a clean full suite.
