# WASP v18.10.0c — GitHub changes-only update

**Baseline: WASP v18.10.0b.** Extract this ZIP, upload its *contents* to their matching paths in KNDPZ/WASP, commit, rebuild and redeploy in Portainer. Do not upload the ZIP itself as a single repository item.

Only the Bio visibility preference remains editable. All account profiles, saved avatars, and public playlists are now viewable to everyone, including guests. Private playlists remain private.

Preserve Docker volumes, user database, MUSIC/R2, D1 state and music mounts. No PowerShell, volume deletion or full music rescan.

Check `/api/version` for `18.10.0c` and perform a hard refresh. See V18-10-0C-GITHUB-RELEASE-NOTES.md for limitations and testing.
