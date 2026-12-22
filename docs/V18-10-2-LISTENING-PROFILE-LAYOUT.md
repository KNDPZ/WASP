# WASP v18.10.2 — Expanded Listening Profiles & Public User Links

**Upgrade baseline:** v18.10.1 (Social Listening Profiles & Telemetry Controls). This is an additive, UI-focused follow-up that uses the existing D1 user-listening table and existing profile/visibility endpoints.

## What changed

- Artist and album mosaics each request **up to 13** ranked entries, filling the 4 × 4 tile grid when enough distinct data exists. The leading tile continues to occupy four grid cells. Never invent entries to fill gaps.
- Top songs and recently listened each request **up to 20** items; the panel retains a five-row tall viewport with internal keyboard, touch, mouse-wheel and scrollbar navigation. Rankings remain 30-day verified plays; recently listened is reverse chronological within the same window.
- Top genres remains top five, including the requirement for locally verified track metadata.
- The listening clock uses the same 24-sector annular SVG geometry and busiest-hour indicator as the server telemetry page, but is calculated from the member's own confirmed plays and the captured local time offset.
- The signed-in user's **Bio** tab immediately loads the private, full listening profile beneath their avatar and public/private playlist counts. There is no separate preview click.
- The **Account settings** tab now contains **About me** and **Public profile** (biography/telemetry visibility, granular toggles) above change-username and change-password controls.
- In **Playlists → Users playlists**, the displayed owner name is an independent clickable link. Local owner profiles open on a shareable `/#profile/<uuid>` route; remote approved WASP peer owners open on their corresponding WASP origin. Guests can view only the public subset from `/api/social/profiles/<uuid>`.
- Public profile playlist cards open the normal public playlist route for guest visitors, not a signed-in user's private editing route.
- Build metadata, sidebar release display, admin/mobile version reporting and browser asset versions are synchronized to v18.10.2.

## Privacy, data, compatibility

The owner-only `/api/social/me/telemetry` endpoint still requires an authenticated user, independent of public display preferences. Public profiles are still filtered **server-side** by `show_telemetry` and `telemetry_sections`; disabled sections and private playlist counts are never returned in public API responses. Hearts and stars still default to hidden, even when public telemetry is enabled. Nobody else's personal listening history is retroactively inferred from global server data.

No database schema changes, rescan, Docker volume reset, music download or external API calls are introduced. Existing user listening records and preferences remain intact. A user with fewer than 13 distinct artists or albums simply sees the available entries. No music player remount occurs when browsing a profile.

## GitHub + Portainer upgrade

1. Back up the current v18.10.1 source and your persistent WASP data.
2. Extract the **changes-only, GitHub-root-ready ZIP** locally and upload the extracted files into their matching folders in `KNDPZ/WASP`. Preserve directory structure; do not upload the ZIP file itself as a GitHub repo item.
3. Commit the source and **rebuild/redeploy the Docker image** using the existing Portainer stack. Restarting an already-built image does not deploy new code. For Cloudflare Workers, build/deploy the connected branch.
4. Keep existing `/music*` mounts, scanner caches, environment bindings, D1/R2, playlists, user photos, and persistent Docker volumes. Do not run `docker compose down -v`.
5. Confirm `/api/version` returns `18.10.2`, hard-refresh the browser and verify the Bio, Account settings, user-playlist owner links, and guest `/#profile/<uuid>` route.

## Test notes

- Source/JavaScript syntax checks and v18.10.1 social-privacy tests should pass.
- Unit tests cover 13/20 result limits, five-row scroll containers, circular clock markup, owner-first rendering, owner link navigation and guest public profile filtering.
- Deployment on the user's live ZimaOS/Portainer server is **not** automatically performed by this package.
