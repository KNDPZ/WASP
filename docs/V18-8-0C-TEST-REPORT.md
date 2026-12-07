# WASP v18.8.0c — Test report

**Baseline:** WASP v18.8.0b full-source ZIP mounted from the preceding conversation. The update-only ZIP targets that exact baseline.

## Automated regression

- `node --check public/app.js` — PASS
- `node --check src/index.js` — PASS
- `node --test tests/*.test.mjs` — **364 passed; 0 failed; 0 skipped**
- Six new release-specific tests verify arrow markup/directions, idle state and track eligibility, whole-player collapse/restore, reaction tray access, desktop breakpoint handling, and release/Portainer identity.
- Historical version assertions advanced to v18.8.0c; no existing tests deleted.

## Isolated Chromium checks

Using real player HTML, latest full CSS, and relevant JavaScript handlers extracted from the app, with fixture audio/track data:

| Width | Checks | Result |
| --- | --- | --- |
| 360px | Idle left-only arrow, collapsed/restore states, loaded right arrow, tray open/close | PASS |
| 393px | Same plus visible mobile player controls | PASS |
| 760px | Same at the inclusive mobile breakpoint | PASS |
| 761px | Original desktop repeat/add buttons, both arrow controls hidden | PASS |
| 1080px | Original desktop repeat/add buttons, both arrow controls hidden | PASS |
| 393→1080→393px | Clears collapsed state on desktop, restores original control parents, remounts mobile reaction controls | PASS |

No uncaught JavaScript errors in the fixture.

## Compatibility and limitations

- Mobile-only CSS changes are within `@media(max-width:760px)` except the default rule hiding newly added mobile-only arrows on desktop.
- No changes to server API, database schema, proxy/federation routes, queue persistence, media mounts, Recycle Bin, login or Docker stack names.
- Tests use a **synthetic track and audio state**, not live streaming on ZimaOS, so manual Android verification is still recommended.
- No GitHub push or production deployment performed.
