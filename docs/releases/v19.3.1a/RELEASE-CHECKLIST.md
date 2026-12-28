# WASP v19.3.1a release checklist

- [x] Baseline ZIP fingerprint, CI correction, synchronized labels, identical default slideshow and playlist CSS.
- [x] Ten focused tests, critical suite, 100k index and search fixtures, full regression comparison and package overlay verification.
- [ ] Review actual GitHub commit including .env.example and wait for validation. Keep current image and verified state backup.
- [ ] Check deployed version, admin/update labels, unchanged existing switches, off/on status and resource readings.
- [ ] Confirm normal Home, empty and long queues, account switch, untrusted or removed sources, delists, login/logout and interruption-free playback during navigation.
- [ ] Verify local and remote search, peer counts, nine-cell and custom covers, all ten slides, progressive details and full playlist queues.
- [ ] In staging reproduce one slow capabilities response, sustained failure, changed revision, manual refresh and user navigation during boot. Compare trace and actual network requests.
- [ ] Measure LAN and public route, first and returning sessions, representative mobile clients and sustained memory/CPU/WAL usage. Verify flag and image rollback.
- [ ] Stop for hidden content exposure, stale permissions, lost playlists or queues, repeated downloads under matching conditions, unexpected scans or OOM. M4 acceptance remains open.
