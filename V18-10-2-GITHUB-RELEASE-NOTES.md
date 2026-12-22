# WASP v18.10.2 — Expanded Listening Profiles & Public User Links

**Base: v18.10.1.** This update improves the Social Listening Profiles introduced in 18.10.1 without changing the music scanner, authentication model, user listening schema, or telemetry consent defaults.

### Changes
- Expanded artwork mosaics: up to **13 Top artists** and **13 Top albums**, filling 4 × 4 tiles when sufficient actual listening data exists.
- Top songs and Recently listened: up to **20** items behind the original **five-row, internally scrollable** panel; genre rankings stay top five.
- Converted the listening clock to the **24-sector circular SVG** used by WASP telemetry, including busiest hour and segment details.
- Bio now automatically displays the signed-in member's full listening profile; the preview button is removed.
- Moved **About me** and **Public profile** visibility controls into Account settings above username/password changes.
- Made the owner username clickable in Users playlists. Local users have shareable `/#profile/<id>` public pages; linked remote peers resolve on their own server. Guests may view public details, never hidden telemetry/private playlists.
- Fixed public profile playlist links to use the public playlist route rather than the authenticated editing route.
- Synchronized build/sidebar/admin/mobile/cache versions to `18.10.2`.

### Upgrade
Upload the **extracted contents** of `WASP-v18.10.2-GITHUB-UPDATE-ROOT-READY.zip` into matching paths in GitHub **only if the deployed baseline is v18.10.1**. Rebuild and redeploy the image through Portainer; retain existing volumes, D1/R2 bindings, music mounts, scanner data and environment settings. No PowerShell, database reset or full music scan is required.

### Privacy
Existing default-off public listening telemetry and per-section controls are unchanged. `/api/social/me/telemetry` is owner-authenticated; `/api/social/profiles/:id` returns only server-authorized public fields. No historical anonymous data is reassigned.

### Verification
See `docs/V18-10-2-LISTENING-PROFILE-LAYOUT.md`. Unit tests and syntax checks are included. **Not yet deployed on the live server.**
