# WASP v18.10.4a — Fast Startup Shell & Catalogue Transfer

## Context
The old index.html watchdog displayed "A WASP script could not load" after 45 seconds if *any* script fired an error while the full-screen boot overlay remained visible. In practice this could coexist with a fully running main app waiting for a large `/api/tracks` payload. A full catalogue may exceed 47 MB decoded, and the browser allowed 240 seconds to transfer/parse it. The previous behavior kept the whole WASP page behind the splash screen.

## Changes
- Show the in-page WASP shell and sidebar after an 8-second grace period when the main script is running but the first catalogue request is still in progress. The catalogue continues fetching and replaces the temporary status panel when available. No fake song data is shown.
- Profile pages continue to load during slow catalogue startup because they are independent of song-list downloads.
- The existing `<audio>` element and queue model remain mounted and unchanged. No music mounts, scanner cache, playback route, D1 schema or R2 structure are changed.
- Replace the 45-second global script failure alert with a 15-second diagnostic that distinguishes main-app startup failure from a slow catalogue. A failed optional module can no longer be mistaken for proof the main app did not load.
- Bound a few small ancillary boot reads to 2.5–4.5 seconds so one metadata endpoint cannot indefinitely delay the initial catalogue render.
- Enable `encode gzip` in the bundled Docker Caddy frontends (HTTP and HTTPS). Caddy only compresses eligible response types, reducing large JSON / JavaScript transfer where clients and reverse proxies allow it. Existing compressed responses are not double-compressed.
- Version metadata, app asset URLs and sidebar label updated to v18.10.4a.

## What the update does *not* claim
- It doesn't reduce the number of WASP music tracks or bypass the complete `/api/tracks` response; the full library may take longer to populate on low bandwidth or a busy server.
- It doesn't prove that the live nullsec.site:8080 endpoint or upstream Nginx/Tailscale bridge is fast or healthy. A live network HAR and server diagnostics are still needed to isolate any backend delay.
- Browser-level verification of the slow-network scenario was attempted, but the test environment blocked access to its own local HTTP test server. No live Docker/Portainer or browser deployment was tested.

## Validation
- Five new targeted Node source/behavior checks pass.
- Full Node suite: 513 passed, 34 failed (same total number of previously failing tests as v18.10.4; most are historic version and retired-UI assertions). No new aggregate failure count, but a strict one-to-one comparison of all historical failure names has not been independently established.
- `node --check public/app.js` and `node --check src/index.js` pass.
- v18.10.4 baseline; apply extracted update-only ZIP to matching paths; rebuild full Docker image in Portainer, don't restart the old image.

## After deployment
1. Hard refresh the WASP page at `http://nullsec.site:8080` and inspect Network in developer tools.
2. Confirm `/api/version` reports `18.10.4a`.
3. In slow-network conditions, expect the WASP shell after ~8–9 seconds while the song catalogue continues to load.
4. Check `/api/tracks` timing, status code, transfer size and `content-encoding: gzip` on the response from the actual domain.
5. Confirm playback controls and any queued music session stay mounted, and that loading a song after the catalogue becomes available succeeds.
6. Preserve Docker mounts, D1/R2 bindings, PollenForager, and all existing track metadata/cache.
