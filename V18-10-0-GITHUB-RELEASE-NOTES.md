# WASP v18.10.0 — User Bio & Social Profiles (Draft)

The first working draft of WASP member profiles, built directly on **v18.9.8c**. This update focuses on users and social discovery while preserving the existing music player and playlist features.

## What's new

- Expanded Account settings into a wider, scrolling profile workspace with a left-side **Bio**, **Find users**, **Account settings**, and **Publish & connection** navigation.
- After a regular user logs in, open their Bio profile automatically. Existing music pages and the player remain mounted behind the profile dialog. Administrator login still opens the administrator dashboard.
- Introduced a member profile header with a customizable JPEG/PNG/WebP picture (2 MB maximum), display name, biography (500 characters maximum), public playlist count and owner-only private playlist count.
- Added a new **Find users** section to search member profiles by username and view the details that members opt to make visible.
- Added profile visibility controls for discoverability, biography, picture and public-playlist information. **Members are not discoverable by default.**
- Kept private playlists completely out of public profile responses and user discovery. Only the playlist owner sees their private-playlist count. Public playlists remain public elsewhere in WASP even if a member hides them from their profile page.
- Collapsed **Change username** and **Change password** controls until explicitly expanded.
- Consolidated the existing Publish WASP links and Mobile Bridge controls into one **Publish & connection** tab. Publishing remains available if the Mobile Bridge is disabled.
- Added responsive account and profile UI for desktop and mobile.
- Updated WASP version metadata and website/administrator asset identifiers to **18.10.0**.

## Implementation and privacy

- Creates the additive `user_social_profiles` table on first use; no user or playlist records are migrated or removed.
- Profile images are stored separately in the existing R2-compatible `MUSIC` bucket (`social/avatar/<user_id>`). Images are served through a gated WASP route and are never publicly accessible when the owner hides them.
- New APIs: `GET/PUT /api/social/me`, `PUT/DELETE /api/social/me/avatar`, `GET /api/social/users?query=...`, `GET /api/social/profiles/:id`, and privacy-aware `GET /social/avatar/:id`.
- Public profile reads and search expose only explicitly permitted information. No email, password, session, private playlist membership or private playlist count is shared with other users.
- Existing administrator-only account workflows remain in `/admin.html`.

## Draft limitations

This is the **first editable social/profile draft**, not a completed social network. It does not yet implement follows, direct messages, friend relationships, cross-server user federation, badges or moderation controls beyond the existing WASP account administration. The design and profile fields can be revised in later updates.

## Compatibility

- Upgrade directly from **WASP v18.9.8c**.
- No destructive database migration, music rescan or MP3 modification is needed.
- Existing playlists, private/public visibility, track IDs, playback, reactions, profile accounts and PollenForager connections are retained.
- An existing D1 database and R2-compatible MUSIC bucket are required, as with previous WASP releases.
- Back up persistent WASP storage before deploying. Do not remove Docker volumes.

## Validation

- New social-profile unit and access-control tests pass.
- Existing v18.9.8 playlist tests pass with their version assertions updated.
- Desktop and narrow-screen visual smoke checks passed against example profile data.
- Live ZimaOS/Cloudflare deployment and end-to-end authenticated testing were not performed in this environment.
- The broader regression suite contains long-standing unrelated failures; see the delivery summary for the observed outcome, rather than treating this release as a clean full-suite pass.

## GitHub / Portainer installation

1. Extract the **v18.10.0 changes-only ZIP**, and upload the extracted files into their matching repository folders in `KNDPZ/WASP`. Do not upload the ZIP itself as a lone repository file.
2. Commit the changes and check the GitHub build.
3. Rebuild/redeploy WASP with your existing GitHub/Portainer workflow, preserving the D1/R2 state, Docker volumes, cache and music mount mappings.
4. Verify `/api/version` reports `18.10.0` and hard-refresh the browser.
5. Log in as a normal user. The Bio draft should open automatically. Confirm profile data is saved, try a test image, and opt into discoverability to verify another account can search it.
