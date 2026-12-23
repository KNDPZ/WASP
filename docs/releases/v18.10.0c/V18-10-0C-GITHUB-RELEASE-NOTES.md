# WASP v18.10.0c — Public Profiles & Optional Bio Visibility

### What's changed
- All registered users are automatically discoverable through Find Users, including existing accounts with no saved social-profile record.
- Everyone can open user profiles without signing in.
- Uploaded profile pictures and the public playlist list/count are always visible to visitors.
- The biography is the only profile field members can choose to hide.
- Removed the outdated discovery, photo, and public-playlist visibility toggles from the Bio editor.
- Previously saved visibility flags cannot block public profile reads or be used to hide public playlist information.
- Private playlist lists, IDs, and counts are not returned to visitors; owners still see their own private playlist count.
- Account, music, playlist and PollenForager behavior remain unchanged.

### Compatibility
- Upgrade from WASP v18.10.0b.
- No full music rescan or database reset.
- No required schema migration: existing optional visibility columns are retained but ignored by the new public-profile endpoints.
- Preserve all persistent Docker volumes and music mounts.

### Verification
- Public/private profile API and avatar permission tests, legacy records, and UI visibility checks are included.
- Browser startup JavaScript syntax is checked as part of the release validation.
- Live user data and deployed server interactions have not been tested.

### Deployment
Extract the changes-only ZIP and upload files to their matching locations in KNDPZ/WASP. Commit, rebuild and redeploy using Portainer/GitHub, keeping all persistent storage. Verify `/api/version` returns `18.10.0c` and hard-refresh your browser.
