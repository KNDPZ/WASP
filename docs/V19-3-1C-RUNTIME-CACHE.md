# WASP v19.3.1c — Runtime and Cache Stabilization

Docker skips persistent Cache API reads and writes on /api/tracks, /api/playlists and /api/user-playlists. This applies to revisioned and unversioned requests, even in legacy UI mode. Setting WASP_DOCKER_RESPONSE_CACHE=1 restores legacy caching and may resume growth. The browser delta cache, static frontend bundle and Cloudflare deployment keep their previous behavior. Monitor database reads, CPU and legacy latency.

Settings → General → Storage & Diagnostics shows the Docker state filesystem, cache, expired entry count, trace store, catalogue, R2 and offline metadata. Measurements run on demand with a one-minute reuse window. Only administrators may request this report. The page cannot delete files.

WASP_V19_PEER_BACKOFF=1 opts into progressive delays for scheduled catalogue checks and Docker relay API failures with force legacy off. Delays reset on restart. Audio policy checks, artwork, explicit administrator refresh and manual sync remain available. The Compose stack requests log rotation and opts out of the optional local explorer. Check actual OTLP errors and trace storage after deployment. Existing traces are retained.

Old cache entries require a separate maintenance window. Use scripts/wasp-cache-care.py on the ZimaOS host. Preview first. See docs/releases/v19.3.1c/DEPLOYMENT-INSTRUCTIONS.md for backup, cleanup, verification and rollback instructions.
