# WASP v18.9.1 — ZimaOS music split migration checklist

**No code or documentation instruction should be interpreted as permission to format drives, delete songs, recreate Docker volumes or change the ZimaOS boot drive.** Back up WASP's persistent state, Portainer stack variables and media first. Stop WASP and any downloader writing files during the final cutover.

## Physical paths identified from ZimaOS `lsblk`

- Boot NVMe: `/dev/nvme0n1p8`, with `/DATA/AppData/wasp/music` (verify actual source using `sudo docker inspect`).
- New ADATA SU630 223.6 GB: `/dev/sdc`, btrfs mounted at `/media/250`. **The `/dev/sdX` name can change after reboot; use the mount path and verified filesystem, not the device name, as an identifier.**
- Split pool target: `/DATA/AppData/wasp/music-merged` (must be empty before mounting mergerfs).
- Separate fourth library: `/media/250/DMX-MANUAL` -> Docker `/music4`.

## 1. Confirm mounts on ZimaOS, no changes yet

```bash
lsblk -o NAME,SIZE,MODEL,FSTYPE,MOUNTPOINTS
df -hT /DATA /media/250
findmnt --mountpoint /media/250
sudo docker --config /tmp inspect wasp-v16-staging --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
command -v mergerfs || echo 'mergerfs not available: do not attempt the mount yet'
```

**Stop if** the old `/music` host bind differs from `/DATA/AppData/wasp/music`, `/media/250` is not independently mounted, or mergerfs is unavailable. ZimaOS may include mergerfs on some builds but not others. The shipped helper does not install a package, mount a drive, or change boot configuration unless deliberately invoked.

## 2. Prepare archive while preserving the original

```bash
sudo mkdir -p /media/250/migrated /media/250/DMX-MANUAL
```

For an *example* root-level track (only substitute a filename that truly exists):

```bash
sudo rsync -a --info=progress2 '/DATA/AppData/wasp/music/music1.mp3' '/media/250/migrated/music1.mp3'
sudo cmp -- '/DATA/AppData/wasp/music/music1.mp3' '/media/250/migrated/music1.mp3'
```

For an artist folder, preserve the relative folder name and exact casing. Do not move all songs to an extra `music/` subdirectory: `/music/music1.mp3` must become `/media/250/migrated/music1.mp3` on disk, **not** `/media/250/migrated/music/music1.mp3`. The user may copy multiple files, but no deletion is automated.

## 3. Prepare and mount host union (manual action)

Copy `scripts/wasp-zimaos-pool.sh` from this release to a location on ZimaOS such as `/DATA/AppData/wasp/tools/wasp-zimaos-pool.sh`, then:

```bash
bash /DATA/AppData/wasp/tools/wasp-zimaos-pool.sh check
sudo bash /DATA/AppData/wasp/tools/wasp-zimaos-pool.sh mount
sudo bash /DATA/AppData/wasp/tools/wasp-zimaos-pool.sh status
```

The helper is intentionally limited to the **three paths** above and requires a preinstalled mergerfs command. Mounting creates hidden non-music markers (`.wasp-pool-original` and `.wasp-pool-archive`) in the two independent branches so WASP can detect a missing source. It uses `original=NC:archive=RW`—no new files should be created in the nearly-full boot branch via the union—and first-found reads. It does **not** create a persistent boot service. If its checks fail, **do not continue to Portainer**.

To validate from the host, check `ls -l /DATA/AppData/wasp/music-merged/music1.mp3` and a second song that remains on the boot drive. The paths inside `/music` must match their pre-migration names exactly.

## 4. Update Portainer stack environments (Git-managed Compose)

This release already has the existing `${MUSIC_FOLDER}:/music` and `${MUSIC4_FOLDER}:/music4` bindings. In **Portainer → Stacks → wasp → Edit stack settings → Environment variables**, set:

| Variable | Value |
|---|---|
| `MUSIC_FOLDER` | `/DATA/AppData/wasp/music-merged` |
| `MUSIC_MOUNT_MODE` | `ro` for initial testing (write/recycle operations under `/music` will not work) |
| `MUSIC4_FOLDER` | `/media/250/DMX-MANUAL` |
| `MUSIC4_MOUNT_MODE` | `ro` (DMX or other host writer can write directly to the physical folder) |
| `WASP_MUSIC_POOL_REQUIRED` | `1` (required; do not omit) |
| `MUSIC_SCAN_PATHS` | `/music` (keep existing setting unless deliberately scanning other roots) |

Keep the current persistent volumes, upload mount, recycle directory, other music mounts, and secrets unchanged. **Do not add `/media/250/migrated` to `/music4`.** In Git mode the Compose changes in v18.9.1 must be present in the branch Portainer actually pulls; saving env settings alone does not change a running container.

After a backup and a successful host pool check, stop WASP for the cutover and use Portainer's Git pull/redeploy (it will recreate the service). Do **not** use `docker compose down -v`. Verify:

```bash
sudo docker --config /tmp inspect wasp-v16-staging --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
sudo docker --config /tmp exec wasp-v16-staging sh -c 'cat /music/.wasp-pool-original /music/.wasp-pool-archive && ls -l /music/music1.mp3'
sudo docker --config /tmp logs --tail 100 wasp-v16-staging
```

Check track playback, playlist references, cover artwork and manual folder refresh; verify the new guard does not log a missing-pool error. `/music4` can be added to Admin → Music Folders separately, if desired.

## 5. Free the boot SSD only after verification

Initially, keep the original copy of the migrated song. Mergerfs hides duplicates from the unified view but the original still occupies boot SSD space. Only after you confirm bytes match, playback and playlists work, and your backups are usable, remove the original physical copy **via its host path** under `/DATA/AppData/wasp/music/` using your preferred manual file manager. Do not delete through `/music` in the Docker container or through the pool path (that could affect the wrong branch). The release has **no automatic delete command**.

## Power cycles and rollback

**The helper's mergerfs mount is not made persistent.** Do not rely on unattended reboot/deployment until you have a ZimaOS-supported mount-at-boot mechanism ordered after `/media/250` and before WASP. If the pool isn't present, the v18.9.1 scanner guard avoids an empty rescan, but Docker can still bind an empty host mountpoint if the pool was not brought up. Service startup may be degraded until the mount is restored and the container recreated.

To roll back while **all originals still exist**, stop WASP, reset `MUSIC_FOLDER` to `/DATA/AppData/wasp/music`, set `WASP_MUSIC_POOL_REQUIRED=0`, and redeploy. The original `/music` tracks are then served directly. **If originals were already deleted, do not roll back to the old music folder** until they're restored, or those songs will be missing. Leave the merged storage intact until rollback validation succeeds.

A merged filesystem is not a backup; failing or unmounting either SSD can affect some songs. The original boot SSD remains highly utilized until selected originals are safely removed.
