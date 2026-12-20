# WASP v18.9.7 — PollenForager Master Artist Profiles

**Upgrade baseline:** WASP v18.9.6a. **External provider:** PollenForager v0.1.9 (BioScrapper compatibility retained).

## New: administrator-approved master artist display grouping

WASP can retrieve an authenticated, read-only master-artist map from a configured PollenForager server. PollenForager preserves its source Last.fm profiles, gathered images, identities and manually curated aliases; WASP applies no new MP3 scraping or metadata rewrite.

Under **Admin → Artist Information & PollenForager** (`/admin#artistbio`):

1. Enable PollenForager and save its server URL plus read-only API key in the existing settings form. Existing `BIOSCRAPPER_URL` and `BIOSCRAPPER_API_KEY` environment variables are still supported.
2. Configure the **master artist display name**, approved Last.fm sources, and **WASP aliases** in PollenForager's own artist editor. For example, master `+α / Alfakyun` with exact aliases `+a` and `+α/あるふぁきゅん。`.
3. Click **Load PollenForager profiles** to retrieve those approved groups (no browser API key exposure). Select the masters to group in this WASP instance.
4. Optionally add **additional exact WASP credit lines** under a selected master. A multi-artist credit such as `Sabaton & Tina Guo` can add that song to the chosen master without deleting Tina Guo's individual credit. These mappings use exact credit names (including a joined artist/album-artist field), not fuzzy substring guesses.
5. Check **Enable reviewed master-profile grouping in WASP**, click **Apply selected profiles**, and type the confirmation phrase. Refresh the music web player to display the merged artist cards and artist-page catalogue.
6. Click **Disable grouping** to revert to WASP's original display grouping. The reviewed map remains saved so it can be re-enabled; no music data is rewritten.

The review snapshot is stored in WASP's existing `settings` table (`pollen_merge_groups`, `pollen_merge_enabled`), without creating new tables. It remains usable if PollenForager is temporarily unavailable, and is refreshed only by explicit administrator action. If PollenForager is disabled in WASP, the grouping is also inactive.

## What a merge affects

- The master artist's list entry, artist-page song count, Popular track list, discography, artist quick-search and artist links use approved exact aliases.
- Full track-credit strings and explicitly joined multi-artist or album-artist fields can include the recording on a chosen master's page. Original collaborators remain discoverable.
- PollenForager image galleries, biographies, tags and similar artists resolve by the **approved PollenForager master artist ID**, not by guessed names. Last.fm-ranked songs remain restricted to HIVE-playable tracks and show existing HIVE play counts.
- Unicode-only artist names now receive nonempty keys in WASP's artist index; existing ASCII-based artist normalization remains unchanged.
- Album and track playback, hashes, media paths, original artist metadata, playlists, hearts/stars, HIVE telemetry, peer configuration and scanner indexes remain unchanged.

## Critical identity safety

**Name aliases represent an administrator-approved grouping, not evidence that two artists are the same person.** For ambiguous names such as `Kyla` or `Leo`, do not map a broad shared credit to one master unless every affected recording has been reviewed. For uncertain songs, leave the original artist grouping unchanged. Future per-track identity verification may offer a stronger alternative to name grouping.

Never merge artists simply because Last.fm's similar-artists list or tags overlap. Changes are deliberately read-only display projections and can be reversed. A master with no approved alias is not applied. Conflicting aliases across masters are rejected.

## Connection and fallback

PollenForager configuration remains optional and disabled by default for existing WASP installations. Existing WASP metadata scrapers still operate when it is absent, disabled, offline or missing a specific section. In Docker/Portainer or Cloudflare Workers, the WASP server must be able to reach the configured private LAN address or HTTPS PollenForager URL. No browser-side secret is required.

## Validation and limitations

- This update is based on the exact WASP v18.9.6a source, with no destructive database migration or re-scan required.
- Unit tests cover Unicode aliases, duplicate/conflicting names, explicit administrator-approval validation, preserved original metadata/track identifiers, multi-artist credits and master-ID enrichment.
- Integration on the user's live ZimaOS, Portainer, S1 and nullsec.site deployments remains unverified; verify with one or two curated groups before applying broad changes.
- Grouping does **not** produce a verified per-recording identity split for tracks already mixed under one shared artist name. That needs recording-level IDs and later WASP functionality.

## Safe deployment

Upload the changed files in the GitHub-root-ready ZIP directly to the matching paths in `KNDPZ/WASP` based on v18.9.6a. Trigger your normal build and redeploy. No PowerShell installer is required. Preserve all existing Docker volumes, `/app/.wrangler/state`, D1/R2 bindings and music mount paths. Do not use `docker compose down -v`.

**GitHub Release title:** `WASP v18.9.7 — PollenForager Master Artist Profiles`
