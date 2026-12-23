# WASP v18.10.3 — Seamless Profiles & Playback-Safe Accounts

**Update baseline:** WASP **v18.10.2**. This release moves the account/social UI fully into the main `index.html` player application and preserves the authenticated public/private profile API split. It does not alter music storage, scanner policy, playlists, D1 tables, or PollenForager.

## Changes

- **Profile is now a real page** at `/#profile`, not a modal. The main sidebar item previously named **Account settings** is now **Profile**. The user sees six sections: Bio, Find users, Account settings, Publish & connection, Playlist settings, Log Out. Existing account settings, mobile keys, publisher permissions, passwords and social visibility forms are retained in this in-page UI.
- **Change picture and Remove picture live in Profile → Account settings**; Bio shows the profile avatar only. Avatar upload remains limited to JPEG, PNG or WebP, maximum 2 MiB, using the existing owner-authenticated avatar API. No change to storage location or privacy defaults.
- **Playback-safe account actions:** regular user login returns to `/#profile`. Registration can immediately log in and open `/#profile` using the newly created account; if automatic sign-in fails, the usual sign-in form appears. Logout invalidates the session and returns to Home without a full document reload, intentionally preserving the existing mounted audio player, playback position and in-memory queue. This is an architectural guarantee of no deliberate audio reset, not an assertion about all network interruptions on a live server.
- **Playlist management:** Profile → Playlist settings navigates to `/#user/private` using the existing playlist management page. Logging out does not erase the current browser playback queue.
- **Member discovery:** Clicking a public playlist creator opens `/#profile/<member-id>`, selecting Find users and displaying that member's public profile in-page. This also works for anonymous visitors. Search results also navigate to shareable profile routes. Public APIs continue to filter hidden listening sections and private playlist records server-side.
- **Legacy links:** Existing `/#settings` links redirect internally to the in-page profile workspace, without reloading the player.
- **Featured slides:** The admin's built-in sample featured slides now use the 10-slide, lime-accented CSS/SVG design provided by the user, with Playlists and Community Bio first. A standalone default HTML source is included as `public/featured-default.html`. Saved administrator slide HTML is **not overwritten** on upgrade; select the updated sample under Admin → Featured slides and save if you want to replace an existing custom configuration.
- **Version synced:** website/sidebar, admin, Worker API, mobile bridge and cache-busted core assets identify **18.10.3**.

## Safety, privacy and compatibility

- No migrations, no new database tables, no full music scan, and no audio metadata or music file changes.
- Existing `/download`, Docker media mounts, persistent database/volume data, D1/R2 bindings and PollenForager configuration remain unchanged.
- Authenticated `/api/social/me` and `/api/social/me/telemetry` remain separate from public `/api/social/profiles/:id`; public replies retain existing visibility filters.
- The new profile is an in-page `index.html` route; **the `<audio id="audio">` element and the player remain mounted** while profile content changes.
- Administrators still open their separate `/admin.html` dashboard and may interrupt music if they navigate away. The uninterrupted-account-action change applies to regular user login, registration, and logout.

## Verification

- `node --check` passed for `public/app.js`, `public/social-profile.mjs`, `public/admin.js` and `src/index.js`.
- **9/9 new focused v18.10.3 tests passed** (in-page navigation, avatar editor placement, guest profile routing, safe session handling, default featured slide ordering).
- Additional Chromium browser smoke test using a mocked social API passed, confirming avatar remains visible on Bio without picture editing; Change/Remove picture appears under Account settings; existing telemetry visibility form and guest public profile render.
- The **full aggregate Node suite** reported **503 passed, 34 failed** out of 537, including the 9 passing new checks. Failures include legacy assertions requiring previous fixed version numbers, the retired modal design, guest routing assumptions, or the seven-slide admin sample. These failures were **not** marked as passing, and need review before using this branch with a strict CI gate.
- **Not tested on the user's live WASP Docker/Portainer or Cloudflare deployment.** Test real authenticated playback and browser sessions in staging prior to production.

## GitHub release title

`WASP v18.10.3 — Seamless Profiles & Playback-Safe Accounts`

## Upgrade and rollback

Extract `WASP-v18.10.3-GITHUB-UPDATE-ROOT-READY.zip` locally. Upload/commit its **contents** into corresponding paths in `KNDPZ/WASP` when the current source is exactly v18.10.2. Rebuild and redeploy your existing Docker image via GitHub/Portainer; restarting an old image does not apply source changes. Preserve all Docker volumes/mounts and bindings; never use `docker compose down -v` for this update. Verify `/api/version` returns `18.10.3`, then hard-refresh the browser. To roll back, redeploy the previous Git commit while retaining volumes and database.
