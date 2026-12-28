# WASP v19.3.1 — Artwork, Bridge and Network Optimization

The playlist play control is fixed on both rollout paths. Mosaic cells now stay below the button. Clicking elsewhere on the cover opens the playlist. Keyboard focus and the existing touch rules remain in place. Custom cover failures retain their mosaic fallback.

Set WASP_V19_NETWORK_POLISH=1 with force legacy off to trial the following browser changes. The default is 0. Reload with /?wasp_network=0#home for a control.

- Tiles rendered by the shared art helper and playlist mosaic cells enter a four-slot queue near the viewport. A 180 px margin starts work before scrolling. Detached pending cells are skipped. Slow initial loads release their slot after 20 seconds. This limit does not cover custom covers, direct images, fallbacks or audio.
- Local track, artist and album artwork URLs include the current catalogue revision where available. Existing native HTTP caching remains. Mosaic cells reuse 128 px centre crops in page memory for up to five minutes, with at most 48 encoded thumbnails of 32 KiB each. The original is still fetched on a miss. No persistent image store or boot-drive writes. External and relayed URLs retain their source identity.
- Fast Home and the scrolling banner share public settings requests in flight and for 2.5 seconds after success. Explicit refresh bypasses reuse. Settings can load alongside capability checks. The delist request runs alongside bootstrap and must settle before rendering. Existing server filtering remains in place.
- Visible idle polling backs off from two to ten seconds. Active announcements return to two seconds. Errors back off to 30 seconds, with a 12-second request deadline. Hidden tabs skip polling and focus or reconnect requests a refresh. Allow for polling delay when publishing.
- A browser timing mark records the first scheduled animation frame after Fast Home render. This is a diagnostic proxy. Confirm actual interaction separately.

See docs/releases/v19.3.1 for rollback and measurement. No proxy defaults, database schema, scanner schedule, audio prefetch or persistent snapshots changed. The bridge must be measured on the deployed route before tuning compression or proxy settings.
