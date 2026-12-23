# WASP v18.10.4 — Profile Photo Menu & Quick Navigation

**Changes-only baseline: v18.10.3.** Front-end account header update; no database or scanner changes.

## Changes

- **New profile dropdown in the top-right header.** On desktop, hovering the signed-in user's name/picture opens six large WASP-themed choices in this exact order:
  1. Bio → `/#profile`
  2. Find users → `/#profile/discover`
  3. Account settings → `/#profile/account`
  4. Publish & connection → `/#profile/connections`
  5. Playlist settings → `/#user/private`
  6. Log Out → existing authenticated logout action.
- **Profile image replaces the generic person icon.** The small circular image comes from the owner's saved avatar, using `/api/social/me` and the existing same-origin `/social/avatar/<id>?v=<version>` route. It is displayed beside the username, cropped to fill the circular thumbnail. A safe initial/guest icon appears if no image exists or loading fails. No new images or derivative thumbnails are stored.
- **Immediate picture update.** Change picture / Remove picture in Profile → Account settings updates the header thumbnail after the successful server request, without navigating away or reloading the player.
- **Navigation.** Clicking the desktop account trigger enters `/#profile`; hovering presents the shortcut menu. Touchscreens use tap to expand/collapse the dropdown. Keyboard focus, Down-arrow, Escape and `aria-expanded` are supported. The currently active section is highlighted in lime.
- **Lightweight account lookup.** The avatar is loaded once per signed-in identity and again after picture changes, not every 30-second `/api/me` poll; no full page reload is required.
- **Version consistency.** Website/sidebar, Worker/API, mobile bridge and cache-busted assets display `18.10.4`.

## Preserved behavior

- Existing `/#profile` in-page Bio, Find users, Account settings and Publish & connection functionality.
- Public/guest member discovery and playlist-owner links, with server-side listening privacy controls.
- Playback-safe standard account login, registration and logout. Account menu operations update only header or `#list` content; the audio element and in-memory queue are not recreated.
- Existing administrator featured slides and built-in 10-slide default; no announcement changes.
- Music mounts, playlists, Docker volumes, D1/R2 bindings, PollenForager settings and artist caches remain unchanged.

## Testing and limitations

- `npm run build:docs` completed; `node --check public/app.js` and `node --check public/social-profile.mjs` passed.
- **14/14 focused account-menu/profile navigation tests passed** (9 earlier route tests plus 5 new menu tests).
- Full Node test suite: **508 passed, 34 failed, 542 total**. The **34 failure names are identical** to the 34 failures in the previous v18.10.3 source test run; this update introduced no additional failing test cases. Existing failures include outdated assertions for old modal/version/sample-slide behavior. The full suite is not clean and may block a strict CI test gate.
- Not yet tested on the user's actual deployed WASP, real logged-in sessions or media playback. Confirm avatar loading and touch/hover behavior in staging first.

## Upgrade

Extract the `WASP-v18.10.4-GITHUB-UPDATE-ROOT-READY.zip` **contents** and upload each file to the matching location in `KNDPZ/WASP` only when the repository source corresponds to v18.10.3. Commit and rebuild/redeploy through GitHub and Portainer. Do not upload the ZIP itself as one repository file and do not simply restart the old image. Keep all persistent mounts and bindings. Verify `/api/version` returns `18.10.4` and hard refresh (Ctrl+Shift+R).

**Rollback:** Redeploy the prior Git commit/source at 18.10.3, preserving volumes.

## GitHub release title

`WASP v18.10.4 — Profile Photo Menu & Quick Navigation`
