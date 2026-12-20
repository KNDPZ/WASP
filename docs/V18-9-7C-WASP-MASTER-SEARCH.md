# WASP v18.9.7c — WASP-Only Master Artist Search & Save

**Upgrade from:** WASP v18.9.7b. **No PollenForager update is needed.**

## Fixed

- Replaced the plain **Create a WASP-only master artist** field under `Admin → Artist Merge Manager` (`/admin#merge`) with a catalogue-backed search box.
- Debounced search draws administrator-only suggestions from WASP's indexed local artists and cached HIVE peer credits. Each result includes artist artwork and available local/peer song counts. No live scan or external metadata request is triggered.
- Click a result or use the up/down arrows and Enter to select the exact artist credit. Names containing punctuation, slashes, and non-English characters are preserved.
- Click **Create master** to save the master immediately in WASP's existing `pollen_merge_groups` setting. This fixes the earlier unsaved-in-browser-only master behavior.
- New masters are selected in the artist-merge editor immediately, ready for additional alias assignments. Clear the master filter so new cards are always visible.
- Existing masters are reused rather than duplicated; the editor selects them if the same name is entered.
- Master creation is administrator-only, validates name length, respects existing aliases and other masters, and does not need PollenForager to be online.
- An entered custom name is still supported if an artist has not yet been indexed; only the exact credit is affected.

## How to use

1. Open **Admin → Artist Merge Manager** (`/admin#merge`).
2. Type `AC/DC` or another WASP artist name into **Create a WASP-only master artist**.
3. Choose the correct artist in the picture/name dropdown.
4. Click **Create master**. A confirmation says the new master was saved.
5. Optionally search for and add other artist/collaboration credits in the selected master's editor.
6. To activate grouping, select **Enable reviewed master-profile grouping** and click **Apply selected profiles** with the existing confirmation prompt. Already-enabled grouping continues using the new exact master credit immediately.

## Safety / compatibility

- Uses the existing D1 `settings` table; no schema migration and no full music rescan.
- No changes to MP3 files, original artist tags, track IDs, playlist membership, user reactions, or audio playback.
- Retains Unicode aliases, multi-master collaboration support, galleries, and optional PollenForager synchronization.
- Uses no secret credentials in public JavaScript.
- Existing instance settings and approved merge mappings are preserved.

## Validation

- Targeted tests cover autocomplete integration, saved master handler, admin-only route, exact AC/DC and Unicode matching, and duplicate alias safeguards.
- Live WASP/Docker browser integration requires testing after deployment.

**GitHub release title:** `WASP v18.9.7c — WASP-Only Master Artist Search & Save`
