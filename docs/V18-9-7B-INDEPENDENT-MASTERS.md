# WASP v18.9.7b — Independent Masters, Multi-Artist Collaboration & Shared Galleries

**Upgrade baseline:** WASP v18.9.7a. **Optional companion:** PollenForager v0.1.9b.

## New

- Create master artists directly in WASP at **Admin → Artist Merge Manager** (`/admin#merge`) without requiring PollenForager. Add exact artist/catalogue credits using saved local and HIVE peer lookups; persist reviewed group mappings in WASP's existing settings table.
- Let one **explicit joined collaboration credit** (for example `Taylor Swift & Keith Urban`) participate in more than one approved master. Both artist pages can include the playable track; original credited name, track ID, MP3, playlist memberships and reactions remain unchanged. Ordinary ambiguous solo names such as `Kyla` may **not** be assigned to multiple masters by name.
- Merge saved PollenForager photos from the approved master's own gallery and other uniquely matched, administrator-approved artist aliases. Duplicate source pages are removed from the returned gallery. Existing artist galleries remain available, with the same fixed-size modal and thumbnail navigation.
- Improve merged-artist artwork: first saved PollenForager master photo, then the original WASP source artist's image (with existing track-artwork fallback), then the WASP default icon. Never show a blank master avatar simply because its name differs from the track credits.
- Add an **optional** synchronization action: send the already-applied WASP master names and exact credits to PollenForager, using a dedicated write-sync key, separate from the existing read-only PollenForager API key. The sync key can be saved under `/admin#artistbio` on the WASP server. PollenForager's state remains unchanged until the admin explicitly clicks Send.
- Retain PollenForager-first optional enrichment and all existing WASP metadata fallbacks. WASP-only master grouping works even with PollenForager disabled or offline.
- Synchronize website, admin, asset cache and build version identifiers to v18.9.7b.

## Limits and safety

- This is **display grouping** based on admin-approved exact credits, not verified per-recording identity separation. It cannot determine which of two singers called Kyla owns an ambiguous file without additional recording-level evidence.
- Multiple masters are allowed for explicit joined collaboration credits; there is no fuzzy partial name matching. An approved shared credit will make the same track appear on each master's page, while playback remains a single recording.
- Gallery aggregation reads **already saved** PollenForager artist records only, requires unique exact matches, and does not initiate Last.fm scraping or overwrite cached images.
- The optional bidirectional sync stores master mapping metadata under a separate table on PollenForager. It does **not** create artist photos or automatically join PollenForager artist source records; curate those through PollenForager's artist editor.
- PollenForager read and write credentials are stored server-side in WASP's existing database, not separately encrypted at rest. Protect backups and use HTTPS or a trusted private network.
- There is no new full music scan, no destructive schema migration, and no music/playlist/file modifications.

## Validation

- Added unit tests for independent master grouping, dual-master collaboration credit, prevention of shared solo-name ambiguity, and combination of saved galleries while skipping ambiguous PollenForager records.
- WASP full automated suite: **427 passing / 22 failing**; the same 22 failures existed before the update.
- JavaScript syntax checks passed. Live Portainer/ZimaOS, connected peer, Cloudflare and interactive browser tests not performed.

## Install / rollback

1. **Back up** the persistent WASP local state and PollenForager `/download` before deploying.
2. Extract `WASP-v18.9.7b-GITHUB-UPDATE-ROOT-READY.zip` and upload its contents to the matching paths in the `KNDPZ/WASP` GitHub repository **based on v18.9.7a**. Do not upload the ZIP as a repository file.
3. Build/redeploy the Docker image. Keep existing bind mounts and volumes; **do not** run `docker compose down -v`.
4. Confirm `/api/version` reports `18.9.7b`, hard refresh the player, then test one master and one collaboration.
5. For write synchronization, first deploy PollenForager v0.1.9b; copy its new **write-sync key** from API Access into WASP Artist Information settings. Apply reviewed mappings, then click **Send reviewed masters to PollenForager** on `/admin#merge`.
6. Grouping remains reversible by using **Disable grouping**. Keep the prior v18.9.7a image available for rollback. The sync action is not a backup or a way to migrate audio.

**Release title:** `WASP v18.9.7b — Independent Masters & Shared Artist Galleries`
