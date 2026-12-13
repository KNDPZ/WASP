# WASP v18.9.1 — Split Music Storage & Pool Safety

## What's new

- **Optional merged `/music` library** for ZimaOS Docker: original boot-NVMe songs plus moved songs on the ADATA SU630 SSD, without changing the `/music/...` path-based song IDs.
- **Scanner safety guard**: `WASP_MUSIC_POOL_REQUIRED=1` checks the mergerfs mount and both independent source markers before a scan. A missing or unmounted drive blocks rescanning and fingerprint pruning instead of treating vanished tracks as deliberately removed.
- **Manual host setup helper**: checks distinct mounted filesystems, refuses mismatched duplicate files, mounts a mergerfs pool when mergerfs is installed, and verifies two source markers. It never copies, renames or deletes media.
- **Separate `/music4` collection** stays supported through `MUSIC4_FOLDER=/media/250/DMX-MANUAL`. Moving songs into `/music4` directly is not the path-preserving migration method.
- **Version 18.9.1** across source, Worker version endpoint, web asset tags, and README.

## Preserved functionality

The v18.9.0 progressive HIVE startup and deployed version reporting, v18.8.0e Quick Facts date filters, peer music federation, radio, telemetry, playlists, user accounts and Docker volumes remain unchanged.

## Upgrade notes

No D1 schema migration, music rescan, media rewrite, or database reset is required. Pool support is **off by default**, and the existing `/music` Docker bind remains unchanged until the administrator explicitly configures a working union mount and opts into the guard.

The host must actually run mergerfs; Docker/Portainer environment variables cannot create a union filesystem on their own. ZimaOS versions vary: **do not run package installation commands for Debian/Ubuntu on immutable ZimaOS**. A reboot-safe mount mechanism is separate from this release and must be verified before unattended use.

### Testing

Focused Node unit tests cover mount detection, both source markers, enabled/disabled guard behavior, scan/fingerprint blocking, and version reporting. Host mergerfs, reboot resilience, production Docker, live Cloudflare Workers, real drive failover and playback require testing on the intended ZimaOS host.

**ONE HIVE. EVERY BEAT.**
