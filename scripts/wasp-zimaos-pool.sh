#!/usr/bin/env bash
# WASP v18.9.1 manual ZimaOS mergerfs pool helper.
# No disk formatting, copying, deletion, fstab/systemd edits, or automatic reboots.
set -euo pipefail
ORIGINAL='/DATA/AppData/wasp/music'
ARCHIVE='/media/250/migrated'
POOL='/DATA/AppData/wasp/music-merged'
SOURCE_MOUNT='/media/250'
ACTION="${1:-check}"
show(){ printf '%s\n' "$*"; }
fail(){ printf 'WASP POOL ERROR: %s\n' "$*" >&2; exit 1; }
need(){ command -v "$1" >/dev/null 2>&1 || fail "Missing required command: $1"; }
check_sources(){
  need findmnt;need stat
  [ -d "$ORIGINAL" ] || fail "Existing source absent: $ORIGINAL"
  [ -d "$ARCHIVE" ] || fail "Archive absent: $ARCHIVE (do not auto-create it on the boot drive)"
  [ ! -L "$ORIGINAL" ] && [ ! -L "$ARCHIVE" ] || fail 'Source path symlink is not allowed.'
  findmnt --mountpoint "$SOURCE_MOUNT" >/dev/null 2>&1 || fail "SSD not independently mounted at $SOURCE_MOUNT"
  [ "$(stat -c '%d' "$ORIGINAL")" != "$(stat -c '%d' "$ARCHIVE")" ] || fail 'Original and archive resolve to the same filesystem. Stop.'
  show 'Verified: original and archive are on different mounted filesystems.'
  show "Original: $ORIGINAL";show "Archive: $ARCHIVE";show "Pool: $POOL"
  findmnt -T "$ORIGINAL" -o SOURCE,TARGET,FSTYPE -n
  findmnt -T "$ARCHIVE" -o SOURCE,TARGET,FSTYPE -n
}
check_collisions(){
  # Validate overlapping relative files to avoid mergerfs silently hiding mismatched audio.
  # Duplicate byte-identical files are safe during the copy-first migration phase.
  need find;need cmp
  local count=0
  while IFS= read -r -d '' file; do
    rel="${file#"$ARCHIVE"/}"
    case "$rel" in .wasp-pool-original|.wasp-pool-archive) continue;; esac
    if [ -e "$ORIGINAL/$rel" ]; then
      if [ -L "$ORIGINAL/$rel" ] || [ -L "$file" ]; then fail "Overlapping symlink refused: $rel"; fi
      if [ ! -f "$ORIGINAL/$rel" ] || ! cmp -s -- "$file" "$ORIGINAL/$rel"; then
        fail "DIFFERENT CONTENT at the same path: $rel. Do not mount until reconciled."
      fi
      count=$((count+1))
    fi
  done < <(find "$ARCHIVE" -type f -print0)
  show "Verified: $count overlapping files contain identical bytes. No conflicting files found."
}
verify_pool(){
  need findmnt
  type="$(findmnt -n -o FSTYPE --mountpoint "$POOL" 2>/dev/null || true)"
  [ "$type" = 'fuse.mergerfs' ] || [ "$type" = 'mergerfs' ] || fail "Pool not mounted as mergerfs at $POOL (found: ${type:-none})"
  [ "$(cat "$POOL/.wasp-pool-original" 2>/dev/null)" = 'WASP_POOL_ORIGINAL_v1' ] || fail 'Original marker invisible through pool.'
  [ "$(cat "$POOL/.wasp-pool-archive" 2>/dev/null)" = 'WASP_POOL_ARCHIVE_v1' ] || fail 'Archive marker invisible through pool.'
  show 'OK: mergerfs pool and both storage-source markers are visible.'
  findmnt --mountpoint "$POOL" -o SOURCE,TARGET,FSTYPE
}
case "$ACTION" in
  check)
    check_sources
    if command -v mergerfs >/dev/null 2>&1; then mergerfs --version | head -n 1; else show 'mergerfs is not installed / not in PATH. Pool cannot be mounted yet.'; fi
    check_collisions
    ;;
  mount)
    [ "$(id -u)" -eq 0 ] || fail 'Run this action with sudo.'
    need mergerfs
    check_sources
    check_collisions
    if findmnt --mountpoint "$POOL" >/dev/null 2>&1; then fail 'Pool already mounted. Use status; do not mount a second pool.'; fi
    if [ -e "$POOL" ]; then
      [ -d "$POOL" ] || fail 'Pool path exists and is not a directory.'
      [ -z "$(find "$POOL" -mindepth 1 -maxdepth 1 -print -quit)" ] || fail 'Pool mountpoint is not empty. Refusing to hide its contents.'
    else
      mkdir -p -- "$POOL"
    fi
    # Mark each independent branch for scanner safety. Marker files are NOT music.
    printf 'WASP_POOL_ORIGINAL_v1\n' > "$ORIGINAL/.wasp-pool-original"
    printf 'WASP_POOL_ARCHIVE_v1\n' > "$ARCHIVE/.wasp-pool-archive"
    # The boot NVMe is no-create; newly created files in the pool prefer the archive SSD.
    mergerfs -o 'allow_other,category.create=ff,category.search=ff,cache.files=off' "$ORIGINAL=NC:$ARCHIVE=RW" "$POOL"
    verify_pool
    show 'Pool is mounted for this running system only. Configure a reliable boot-time mount BEFORE unattended WASP starts.'
    ;;
  status)
    check_sources
    verify_pool
    ;;
  *) fail 'Usage: wasp-zimaos-pool.sh check | mount | status';;
esac
