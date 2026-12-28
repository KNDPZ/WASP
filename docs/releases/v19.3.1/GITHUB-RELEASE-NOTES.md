# WASP v19.3.1 — Artwork, Bridge and Network Optimization

Fixed an issue where downloaded mosaic artwork could cover the Play button on user playlists. The cover still opens the playlist and the button starts the queue. The fix applies immediately after upgrading.

The optional network update limits simultaneous artwork loads, reuses small mosaic thumbnails, shares site settings requests and reduces announcement checks while idle. Includes read-only browser and bridge diagnostics.

Upgrade from v19.3.0 without SQL changes. Keep WASP_V19_NETWORK_POLISH=0 during initial verification. Set it to 1 and redeploy to trial the network changes. Revert to 0 and reload for quick rollback. Existing HIVE, browser delta cache, scanner schedule and default slides are preserved.

Local tests reproduced the old overlay problem and verified the fix with both flag settings. Full regression results and inherited failures are in VALIDATION-REPORT.md. Live browser and bridge performance remain pending.
