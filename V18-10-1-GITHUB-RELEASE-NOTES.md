# WASP v18.10.1 — Social Listening Profiles & Telemetry Controls

WASP v18.10.1 builds on **v18.10.0c** and introduces account-scoped listening statistics with configurable public visibility, plus member profile photos in the administrator's Users dashboard.

## What's new

- **Admin → Users:** display each account's saved profile picture alongside its username, falling back to an initial where none is saved. Does not duplicate avatar files or change administrator permissions.
- **Bio → Listening profile:** Last.fm-style, artwork-forward top 10 artists and top 5 albums; top 5 listened songs; latest 5 listened songs; top 5 verified genres; a 24-hour listening clock; and hearted/starred items.
- **Bio → Public profile controls:** `Show listening telemetry to others` is **off by default**. Checking it expands a details panel with independent checkboxes for all eight sections, including hearted and starred items. Hearts/stars are off by default even when telemetry sharing is enabled.
- Profile owners can preview every section without publishing their listening history.
- Public profiles expose only the explicitly selected fields. Biography visibility remains separately optional, while usernames, pictures, and public playlists retain v18.10.0c's always-public rules. Private playlists and their counts remain owner-only.
- The player records signed-in members' **new confirmed listens** on this WASP instance into a dedicated table. The existing server/HIVE telemetry and the previous anonymous listening history are never attributed retroactively to a user. Confirmation still occurs after playback reaches the existing 10-second threshold, using the same per-play UUID to avoid double attribution on retries.
- No music copies or photo copies are created. Local/personal listen records are pruned opportunistically after 90 days; the shown song and artist rankings cover the most recent 30 days. Existing artist and album art routes are reused.
- Top genres rely on already verified local track genre metadata. When no genre is available, the section reports no data rather than guessing.
- Signed-in hearts and star votes use the account's existing reaction records. Private user playlists are excluded from public starred results.

## Privacy and data handling

The user's `show_telemetry` field defaults to `false` for every account, including existing users. Saving a disabled section prevents that field's data from being returned from public profile APIs; browser-only hiding is not relied on. Owners can still preview and manage their data. The separate `user_listen_events` table associates future 10-second-confirmed plays with the **authenticated session** rather than an IP, visitor token or a server-wide listening count. Data is not federated as user-specific history to connected peers.

A small, additive alteration extends `user_social_profiles` with `show_telemetry` and `telemetry_sections` fields. `user_listen_events` is created on demand for a signed-in confirmed listen. No existing data is dropped. Users who never opt in to telemetry display remain publicly invisible in these sections.

## Compatibility and installation

- **Upgrade baseline: WASP v18.10.0c**. Upload the *extracted contents* of the changes-only ZIP to the matching paths in `KNDPZ/WASP` (not the ZIP as one GitHub file).
- Commit, rebuild and redeploy with the current Portainer stack. Preserve Docker volumes, Cloudflare D1/R2 bindings, `/music*` mounts and PollenForager settings.
- No full music scan is required. No PowerShell installer is needed.
- Check `/api/version` for `18.10.1` and hard-refresh the browser.
- Test with an existing user: change the telemetry visibility controls, open the profile from Find Users in a signed-out window, play a new song while signed in for at least 10 seconds, then inspect the 30-day rankings. Verify the administrator avatar row and private playlist protection.

## Verification

- New focused social-profile/telemetry tests passed (22/22 combined with existing social-profile tests).
- Browser mock demonstrated Bio settings, eight opt-in checkboxes, owner preview, user search and a public listening profile without script errors.
- Local SQLite integration verified the schema migrations, confirmed listening rows, the ranked outputs, hearted and starred records, and private-count omission.
- Full Node regression: **502 passed, 22 previously known failures**. No additional failures after version-assertion test updates.
- Clean-package SHA-256 and syntax checks included.
- **Not yet tested on the user's actual Docker or Cloudflare deployment.** Historic anonymous plays cannot be assigned to an account; user rankings begin with new signed-in plays after deployment. Genre availability depends on existing metadata.
