# WASP v19.3.1b release checklist

## Local evidence

- [x] Exact v19.3.1a archive identified in VALIDATION-REPORT.md. Release labels and admin guide synchronized.
- [x] Default-off delivery, force-legacy handling, URL bypass, hashed files, changed dependency, mismatch rejection and network flag behavior tested.
- [x] Original stylesheet, ten-slide default document and known failure list preserved byte for byte.
- [x] Critical, focused, full and 100k checks run. Read the report for 34 unresolved inherited failures and browser fixture limits.
- [x] Original roadmap preserved. M4 remains open.

## Operator checks before broad use

- [ ] Verify updated GitHub tree including .env.example and generated assets. Review CI for the actual commit.
- [ ] Save stack, environment, previous image and verified state backup. Confirm restore procedure.
- [ ] Deploy disabled and check existing flags, container health, Home, search, HIVE, browser cache, playlists, login, playback and default slides.
- [ ] Enable, verify local and bridge output, compare cold and warm timings, inspect request headers, check browser console and monitor CPU, memory, errors and restarts.
- [ ] Exercise delists, permission changes, guest profile restrictions, queue recovery, profile navigation, both playlist artwork types, mobile and ongoing playback.
- [ ] Test blocked startup file recovery in a disposable browser session, then disable, redeploy and verify rollback before closing M4.
