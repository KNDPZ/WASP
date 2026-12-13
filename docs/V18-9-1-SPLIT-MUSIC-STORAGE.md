# WASP v18.9.1 — Split Music Storage & Pool Safety

This release enables an **optional, guarded mergerfs-backed `/music`** for ZimaOS Docker deployments. It does not implement filesystem unioning in JavaScript. The host must expose a *verified, mounted* union folder to Docker before Portainer is changed.

## The contract

| Physical host location | Role | Docker-visible location |
|---|---|---|
| `/DATA/AppData/wasp/music` | Original boot-NVMe songs | Contributes files to `/music` |
| `/media/250/migrated` | Selected songs moved to the ADATA SU630 SSD | Contributes files to `/music` |
| `/DATA/AppData/wasp/music-merged` | Host mergerfs mountpoint (not an actual music storage branch) | Bind to `/music` |
| `/media/250/DMX-MANUAL` | Independent DMX/manual collection | Bind to `/music4` |

For instance, a song originally seen as `/music/music1.mp3` can be stored at `/media/250/migrated/music1.mp3` while WASP still sees `/music/music1.mp3` and preserves its path-derived folder-track ID. **Do not put the archive inside `/music4`**: that would give songs different IDs if indexed again there.

## What's changed in WASP

- Numeric version advanced to 18.9.1 in package, Worker and cache-busted web assets.
- Opt-in `WASP_MUSIC_POOL_REQUIRED=1` in Docker Compose enables a scanner/fingerprint *fail-closed* check. Every scan checks that `/music` is on a mergerfs filesystem and that original/archive markers are accessible. When any check fails, the scanner refuses to rebuild/prune local track metadata. It logs an error and reports a folder scan error. The current listening session may still fail if the underlying disk is unavailable—this safeguard is **not** redundancy or backup.
- `scripts/wasp-zimaos-pool.sh` is an explicit **host-side helper** for `check`, `mount` and `status`. It checks the ADATA SSD is mounted, refuses same-device branches, refuses conflicting overlapping file contents, and never deletes music. It creates two tiny marker files only when the administrator invokes `mount`.
- Existing `/music2`, `/music3`, `/music4`, D1/R2, accounts, music, HIVE federation, Quick Facts and progressive startup are unchanged.

## Important limits

- ZimaOS is immutable/Buildroot-based, and `mergerfs` installation varies. The helper **does not install** it or configure persistence across reboot. Check with `command -v mergerfs` before using the helper. A working host mount may require a separate, trusted systemd/sysext or container setup.
- **Do not redeploy WASP to the new pool before it mounts successfully and both source markers appear.** If `/media/250` isn't a separate mounted SSD, the helper refuses to mount.
- A single pool path does **not** cause Docker to union branches; mergerfs creates the actual union. Do not bind `/media/250/migrated` directly to `/music`, which hides remaining boot-drive songs.
- Mergerfs first-found search prioritizes original existing files when duplicates share a name. Duplicates must be byte-identical for helper `mount` to proceed; preserve the original files until validated. Deletion of original files is a separate manual, backup-dependent action.
- This is not drive redundancy, RAID, a filesystem migration tool, a new D1 migration, or automatic rebinding on reboot.

Read [ZimaOS migration steps](V18-9-1-ZIMAOS-MIGRATION.md) before touching the stack.
