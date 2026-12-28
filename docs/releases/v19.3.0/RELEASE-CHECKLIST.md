# WASP v19.3.0 release checklist

- [x] Default-off configuration, Docker and browser wiring, scope checks, page limits and live fallback.
- [x] Focused Worker and storage tests plus local browser module smoke test.
- [x] Compare the offline full suite against v19.2.1. Review inherited failures in the validation report.
- [x] Synchronize visible labels and verify the default slides and package overlay.
- [ ] Back up current state and stack, verify restore independently, retain previous image.
- [ ] Run the off/on checks in DEPLOYMENT-INSTRUCTIONS.md. Confirm version on website, admin and update notification.
- [ ] Test fresh and returning Home, all slides, playlists, artists, albums, recent tracks, paging, local and peer search, and playback through navigation. Test queues above 12 without truncation.
- [ ] In staging change, add, reorder and delete items. Compare with the cache bypass. Switch accounts in two tabs and test logout, delist, peer permissions and private playlists.
- [ ] Check storage disabled, quota, eviction, offline/reconnect, older browser, upgrade and downgrade. Verify no unauthorized rows or stale results on the next request.
- [ ] Compare at least 20 cold and 20 returning sessions per configuration on LAN and nullsec.site using the same device, catalogue and route. Include v18.10.5c in isolated staging and v19.3.0 off/on. Record Home usable time P50/P95, transferred bytes, errors, CPU, RAM and WAL. Returning P95 target ≤3 s. Record unmet targets.
- [ ] Exercise flag rollback, verify playback and HIVE, and monitor during sustained use before approval.
