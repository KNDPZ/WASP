# WASP v18.7.0b — Recycle Bin & Safe Duplicate Removal

This release adds **Admin → Duplicate management → Recycle Bin**, a recoverable alternative to permanent folder-duplicate deletion. The feature is **off by default**. Master selection and reference consolidation remain separate operations.

## What it does

- A new admin-only **Recycle Bin** tab sits beside **Exact duplicates** and **File name**.
- The checkbox starts **unchecked** on fresh and upgraded installations. WASP does not create a publicly visible recycle catalogue or move music until explicitly enabled.
- An authorized admin can move an exact SHA-256 **folder-backed** duplicate into `/wasp-recycle`, only after choosing a different verified Master and consolidating **all local references**. Upload/R2 objects are not included in this filesystem-only release.
- The source audio and its surviving Master are verified against current SHA-256 bytes before cleanup. If the source or Master is unavailable, is currently being played, or its references have not been consolidated, the move is refused. The last surviving copy cannot be recycled.
- The Recycle Bin keeps a durable recovery journal with **title, artist, size, original path, time recycled**, and a **Recover** button. Column headers sort alphabetically or numerically, toggle reverse ordering, and default to newest-first. Lists are paged in batches of 100.
- Recovery verifies the quarantined bytes, refuses to overwrite anything now occupying the original path, copies the file back, and triggers an original-root rescan in the background. A missing source drive or read-only mount blocks restoration without deleting the recycled copy.
- Only files transferred by WASP and linked to its journal appear; manually placed files are ignored. Files externally deleted from the recycle directory disappear from the active list, while the audit entry is marked missing.
- Interrupted or uncertain transfers are **never retried automatically**. A moved copy that can be verified is listed for manual recovery.
- The recycle mount gets a persistent identity marker on first enable. If the mount disappears or is replaced, WASP refuses file operations and does not treat all prior entries as deleted.
- **No automatic emptying or retention purge.** Recycle Bin audio remains until an administrator or storage owner removes it separately.

## Portainer setup (existing Git-managed stack)

Back up your persistent WASP app-data volume and music first. Edit **Portainer → Stacks → wasp → Edit stack settings → Environment variables**:

| Name | Value example | Required? |
|---|---|---|
| `WASP_RECYCLE_FOLDER` | `/media/faspeed120/wasp-recycle` | Yes, existing writable host directory |
| `WASP_RECYCLE_WRITABLE_ROOTS` | `/music2` | Yes, explicit container source root |
| `MUSIC2_MOUNT_MODE` | `rw` | Yes, only for `/music2` if you want to move files from it |
| `MUSIC2_FOLDER` | `/media/faspeed120/dmx-manual` | Existing mapped source, retain unchanged |

**Values above are examples, not your confirmed storage paths.** Create or verify your intended recycle folder on the host before deploying. **Do not place the recycle folder within a scanned music directory.** Keep its mount isolated from the music scanner.

The Compose file adds a persistent `/wasp-recycle` bind mount, falling back to an unused named volume **when `WASP_RECYCLE_FOLDER` is blank**. WASP refuses to enable recycling against that fallback. The new `MUSIC_MOUNT_MODE`, `MUSIC2_MOUNT_MODE`, `MUSIC3_MOUNT_MODE`, and `MUSIC4_MOUNT_MODE` variables default to `ro` and therefore preserve existing read-only music mounts. Only make the individual source roots you trust writable; never grant broad filesystem access or Docker socket privileges.

Save Portainer Stack settings and use **Pull and redeploy** on the **same** `wasp` stack. Do not rename `wasp-v16-staging` or the `wasp-v16` Compose service. Visit the Recycle Bin tab and verify that its mount reports **Ready**, then explicitly enable it. If you leave it unchecked, legacy duplicate deletion restrictions remain in force.

## Safe operation sequence

1. Run the SHA-256 folder scan to verify duplicate bytes.
2. Choose **Make Master** for the recording to retain.
3. Run **Consolidate into Master** (individual or bulk). Confirm playlists, events, totals and reactions are preserved on the Master.
4. Open **Recycle Bin** and verify the mounted storage. Enable it only after the Portainer source mount is explicitly writable and authorized.
5. Return to **Exact duplicates** and choose **Move to Recycle Bin** on a non-Master folder recording; confirm. The selected file is copied, SHA-verified and removed from its original location only after verification succeeds.
6. Use **Recycle Bin → Recover** to restore to the exact original path. A path conflict is refused instead of overwriting.

### Limitations and safety notes

- File operations require **Docker**, available mounted storage, and source authorization. Cloudflare Workers cannot move self-hosted files. A native Ubuntu runtime is not covered by the new local Docker storage integration.
- Existing `/music` and `/music2` mount destinations and all track IDs are unchanged. A restored file is reindexed by its original container path. Reindexing time depends on the original music-folder size.
- Only folder-backed files are moved. Web uploads and files on connected peer servers are never moved by this release.
- This release stores additive records in `duplicate_recycle_items` and a small settings key. The physical file and D1/SQLite transactions cannot be atomically committed together; WASP retains a pending journal and does not auto-retry uncertain operations.
- If the original folder is missing, mount the original drive and restore its authorized write access before recovery. Never change the original container path when migrating drives.
- The Recycle Bin is intended for recovering mistakes, **not a substitute for a separate backup**. Test with one unimportant duplicate on a staging WASP instance before enabling it in production.
