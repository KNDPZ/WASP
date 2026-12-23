# WASP v18.10.5c — Responsive Search & Guest Profile Routing

**GitHub Release title:** `WASP v18.10.5c — Responsive Search & Guest Profile Routing`

## Changed

- At mobile and minimum browser widths, the search field consumes remaining header space after the menu and username/avatar, instead of collapsing because of an inherited zero-width input rule. Long usernames are truncated to give search a usable width.
- Hide the main Profile sidebar/mobile-menu item from anonymous visitors, while retaining public access to community member profiles from User Playlists and the Find Users directory.
- Anonymous visitors to `/#profile`, `/#profile/account`, `/#profile/connections`, `/#user/private` and other account-owned routes are sent to `/#home`. Legacy `/#settings` aliases are subject to the same authentication guard.
- On a guest-visible `/#profile/discover` page or `/#profile/<member-uuid>`, display only **Find users** in the profile workspace sidebar; hide Bio, Account settings, Publish & connection, Playlist settings, and Log Out.
- Recheck session status and handle logout or session expiry without reloading the music player. Public user-directory and public playlist creator links remain accessible to guests.

## Compatibility

- Changes are limited to browser routing, layout, version metadata and tests. No database schema, Docker mount, scanner, audio playback, queue, API handler or music index changes.
- Upgrade from WASP v18.10.5b. Do not replace your repository with an older full-source archive if newer edits have been pushed since this release was prepared.
- Release labels and asset cache-busting references are v18.10.5c across the player, admin, Worker and Mobile Bridge metadata.
- Documentation follows the repo-housekeeping convention under `docs/releases/v18.10.5c/`.

## Verification

- Chromium responsive header checked at 280, 320, 360, 500 and 740px, with guest, normal and long signed-in usernames: search stays at least 98px wide for the tested signed-in cases, with no horizontal overflow.
- New guest-route and responsive CSS tests: 7 passed.
- Existing profile, account dropdown and boot tests: 26 passed.
- Full source suite: **532 passed, 34 failed**; the unmodified v18.10.5b baseline had **525 passed, the same 34 failures**. No additional failed test names.
- Source syntax checked by Node; the new version synchronizer ran successfully.
- Live authenticated integration and Docker redeploy have not been performed here. Verify on a test instance before rolling out broadly.

## Release notes for GitHub

WASP v18.10.5c improves the narrow-browser search bar and guest visibility of the new social profile routes. Search now sizes to the actual space left after the account name, and guests no longer see the personal Profile navigation or settings. Guests can still find and view other users' public profiles and playlists. Account-only URLs redirect to Home when signed out. Player and server APIs stay unchanged.
