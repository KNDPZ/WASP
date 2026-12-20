# WASP v18.9.6 — Optional BioScrapper Artist Enrichment

## Release scope

This is an **additive artist-page integration** based on WASP v18.9.5c. It does not modify playback, scanning, playlists, HIVE voting, existing artist metadata tables, or audio-file tags. No D1 migrations are needed: configuration uses the existing `settings` table. All BioScrapper integration settings default to **disabled**.

### Requirements

- BioScrapper v0.1.8a or newer with an API key from **BioScrapper → Admin → API Access**.
- A reachable BioScrapper server (same private LAN for Docker deployments or an HTTPS origin reachable from the Cloudflare Worker).
- WASP administration access to enable the connector at `/admin#artistbio`.

### Docker / Portainer setup

In **Portainer → WASP stack → Environment variables**, add:

| Name | Value |
| --- | --- |
| `BIOSCRAPPER_API_KEY` | Your private BioScrapper read API key |
| `BIOSCRAPPER_URL` | Optional default, such as `http://192.168.1.38:8787` |

The key is made available to Wrangler server-side via `docker/write-dev-vars.mjs`. The key is never included in the public WASP JavaScript, API response, or a URL. Do not commit secrets in `.env` to GitHub. After redeploying, open `/admin#artistbio` to enable the feature and test the connection.

For Cloudflare Workers, set `BIOSCRAPPER_API_KEY` as a Worker secret, and configure an HTTPS-reachable BioScrapper origin in Admin. Private LAN IP addresses are not reachable from a hosted Cloudflare Worker unless you have provisioned a suitable private routing path.

### Artist information behavior

- **Biography:** Prefer verified BioScrapper biography and administrator-curated text; otherwise use WASP `/api/bio`.
- **Lineup:** Continue using the existing WASP `/api/lineup` without modification.
- **Gallery:** Enabled only when BioScrapper has saved images for the matched artist. Clicking the banner opens the gallery; the Gallery tab displays its thumbnails. If none are available, keep the existing single-portrait viewer.
- **Tags:** BioScrapper's saved tags, with genre fallback and clickable tag navigation to already-scraped artists.
- **Similar artists:** BioScrapper's verified saved artist recommendations, falling back to WASP `/api/similar`.
- **Popular:** Match BioScrapper's saved Last.fm-ranked titles against playable HIVE songs; keep HIVE play counts visible. If no playable match exists, retain WASP's HIVE-ranked Popular list. WASP never displays unplayable external tracks as playable.
- **Availability:** Outages, missing records, disabled configuration and rejected requests do not block music or alter the user's queue.

### Duplicate artist identities (Leo / Kyla)

BioScrapper v0.1.8a can hold several identities under the same display name. When more than one identity is known, WASP displays an **identity selector** and will not automatically attach the first biography, ranking or gallery to the combined name. The selection changes information shown, **not track ownership**. This release does **not** automatically split songs, albums or playlists: robust identity-specific WASP track reassignment is reserved for a separate migration after verifying provider identifiers and admin-approved mappings. Do not claim otherwise.

### Security and compatibility

- BioScrapper's private read API key remains server-side; browsers request information from the same-origin WASP adapter.
- Gallery images are proxied from the configured BioScrapper origin using its signed image URL and fixed artist/image indices, not arbitrary browser-provided URLs.
- Existing WASP metadata providers remain operational. The BioScrapper connector is opt-in and disabled by default.
- No music file moves, writes, renames, new scanner jobs or new cloud storage.

### Deployment and verification

1. Apply the **root-ready changes-only package** to the matching WASP v18.9.5c repository source; avoid replacing a newer or divergent branch without comparison.
2. Commit the changed files in GitHub. If deploying through GitHub, use the same configured deployment flow for your Worker or Docker image.
3. After successful build, pull/redeploy the Docker container in Portainer if necessary. Preserve existing D1/R2 and mounted Docker state.
4. Verify `/api/version` reports `18.9.6`, then open `/admin#artistbio` and set the server URL and priority.
5. Test: one scraped artist with gallery, one unscraped artist, BioScrapper unavailable, same-name `Kyla`/`Leo` with multiple identities, older HIVE Popular fallback, music playback, and mobile artist navigation.

### Known limitations

- Live Docker↔BioScrapper communication and a full browser interaction check on the user's production WASP have not been performed.
- BioScrapper's identity registry does not yet provide a bulk verified track-to-identity mapping contract sufficient to safely repartition WASP's existing artist pages. This release only exposes the identity selector.
- The user's older WASP v18.9.5c regression suite contains pre-existing failures; do not interpret those as new regressions.
