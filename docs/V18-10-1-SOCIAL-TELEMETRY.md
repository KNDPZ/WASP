# WASP v18.10.1 — personal listening stats and sharing

### Storage model

`user_social_profiles` receives two additive columns: `show_telemetry INTEGER DEFAULT 0` and `telemetry_sections TEXT DEFAULT '{}'`. A new `user_listen_events` table has a unique `event_id`, `user_id`, `played_at`, source track metadata and the listener's timezone offset. It is separate from `telemetry_events` and `recent_listens`, which are server-wide and not eligible for retroactive user attribution.

Authenticated listen events are accepted only from the session already associated with the existing 10-second confirmed-play APIs. Retries retain the same event UUID. The regular play counter and HIVE federation continue unchanged. Personal listening rows over 90 days old are opportunistically removed, while the user profile displays rankings for the latest 30 days. No new R2 objects are written for listening telemetry.

### API

- `GET /api/social/me` — owner-only profile preferences and owner playlist counts; includes the new telemetry section settings.
- `PUT /api/social/me` — owner-only update for bio, `show_bio`, `show_telemetry`, and `telemetry_sections`. Only the eight supported boolean keys are accepted from the sections object.
- `GET /api/social/me/telemetry` — owner-only preview of every listening section regardless of sharing settings.
- `GET /api/social/profiles/:user_id` — publicly readable profile, including only the sections the account opted in to share. No private playlist IDs or counts.
- `GET /api/admin/users` — admin-only, with public profile picture URL. Photo asset is still served from `/social/avatar/:user_id`.

### Visible sections

`top_artists` (10), `top_albums` (5), `top_tracks` (5), `recent_tracks` (5), `top_genres` (5), `listening_clock` (24 hourly columns), `hearted`, and `starred`. The first six are selected by default *within the selection controls*, but none are shared until the master checkbox is explicitly enabled. Hearted and starred remain unchecked by default. Both always remain independently opt-in.

Top genres only use verified local track metadata; no genre is invented for tracks without it. Hearted and starred use the logged-in member's existing account-linked votes; private user playlists never appear among publicly visible starred playlists.

### Deployment & testing

Upgrade from v18.10.0c. Deploy source files via GitHub, rebuild Docker/Portainer, and preserve volumes. No rescan or PowerShell required. See `V18-10-1-GITHUB-UPLOAD-INSTRUCTIONS.md` in the repository root. Run `node --test tests/v18101_social_telemetry.test.mjs` and the normal `npm test`. No user-specific histories are backfilled from global telemetry, by design.
