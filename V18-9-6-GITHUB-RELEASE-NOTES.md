# WASP v18.9.6 — Optional BioScrapper Artist Enrichment

**Base:** WASP v18.9.5c (`main` source used for this build)

## New features

- **Optional BioScrapper connection:** administrator page at `/admin#artistbio` with server URL, enabled toggle, provider priority, connection test, and key-configured status. BioScrapper integration is **disabled by default**. The private BioScrapper read API key is configured on the server (`BIOSCRAPPER_API_KEY`), not embedded in public JavaScript or uploaded to GitHub.
- **Artist information priority:** WASP can prefer BioScrapper's saved biography, tags and similar artists. The existing WASP metadata providers still operate without BioScrapper and remain fallback providers when BioScrapper is unavailable or a section is missing. The administrator can choose WASP-first instead.
- **Gallery:** artists with verified saved BioScrapper images gain a Gallery tab, photo thumbnails, a full-screen viewer with arrows and thumbnail strip, and click-to-open hero artwork. Gallery images are served through a same-origin WASP proxy; the public UI never receives the private BioScrapper API key. If an artist has no BioScrapper gallery, WASP retains its original portrait behavior.
- **Popular ranking:** available HIVE recordings can be ordered using BioScrapper's stored Last.fm rankings. Songs unavailable from HIVE are excluded; visible HIVE play counts and the existing playback controls remain unchanged. If BioScrapper has no usable ranking, the previous HIVE-based Popular order is retained.
- **Identity safety:** when BioScrapper has multiple distinct identities under the same name, WASP presents an artist-identity choice instead of automatically selecting a biography or gallery. It does not silently split, move, or relabel audio tracks.
- **Artist tags:** display saved tags with navigation to scraped artists with matching tags where available.
- **Configuration:** Docker/Portainer supports optional `BIOSCRAPPER_API_KEY` and `BIOSCRAPPER_URL` environment variables; Cloudflare Workers may use a Worker secret for the key.

## Compatibility and preserved functionality

- No D1 migrations, filesystem changes, track rescans, song remaps, playlist rewrites, identity auto-reassignments, or changes to existing HIVE playback.
- Existing Biography/Lineup/Similar artists and discography sections remain present; Gallery and Tags are additive.
- Existing Docker music mounts, URLs, ports, user accounts, telemetry, playlists, hearts/stars and HIVE sources are not modified.
- The BioScrapper connection is opt-in, isolated, and fail-open to WASP's existing metadata system.
- The release metadata, Worker `/api/version`, public sidebar, and static asset cache keys are synchronized to v18.9.6.

## Important limitations

- **Artist identity-specific song separation is not implemented in this release.** BioScrapper v0.1.8a provides identity candidates but not a batch-verified mapping sufficient to safely split existing WASP tracks. Choosing an identity in the artist information panel changes the information displayed, not which playable tracks the page includes. Future work requires verified per-track IDs and administrator review.
- Photo links must be served from the same origin configured for BioScrapper or a compatible reverse proxy. Hosted Cloudflare Workers cannot directly reach an ordinary home LAN address without a private routing configuration.
- This build has not been deployed on a live WASP production container or connected to the user's production BioScrapper instance.

## Testing

- New adapter tests: **5 passed** (URL validation, same-name ambiguity, selected-identity metadata isolation, HIVE-playable ranking, metadata section filtering).
- Full WASP test suite on this release: **402 passing / 22 failing**. The untouched v18.9.5c baseline had **397 passing / 22 failing**. All 22 failures reproduce on the baseline (largely legacy hard-coded version tests and pre-existing feature tests); no additional failing cases were introduced in the final build.
- `node --check` passes on modified backend and browser JavaScript. `npm run build:docs` succeeds. A live browser and Portainer build have not been run.

## GitHub upload and deployment

1. **Back up** the current Git commit and deployed Docker state first.
2. Download `WASP-v18.9.6-GITHUB-UPDATE-ROOT-READY.zip`. Extract it. Upload the files and directories **inside** the archive to the **root** of `KNDPZ/WASP` (or your exact repository). Replace the matching files while retaining folder paths, commit changes, and allow the existing build/deploy action to run. No PowerShell is required. Do not upload a ZIP as a source file or upload any `.env` secrets.
3. In Docker/Portainer, optionally set `BIOSCRAPPER_API_KEY` to the read key shown in BioScrapper → API Access and `BIOSCRAPPER_URL` to the BioScrapper origin. **Keep all existing WASP volumes/mounts**, and rebuild/redeploy the stack using the updated Git source. Do not prune volumes or run `docker compose down -v`.
4. Verify WASP `/api/version` reports `18.9.6`, open `/admin#artistbio`, enable and test the connection, then check one scraped artist, an unscraped artist, and a duplicate-name artist (`Kyla`/`Leo`).
5. If BioScrapper is offline, confirm artist pages still show existing WASP biographies and Popular rankings, and that playback remains normal.

**Rollback:** revert the Git commit and redeploy the prior v18.9.5c image. No database migration or data conversion is involved.
