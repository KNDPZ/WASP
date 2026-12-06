# WASP v18.8.0b — Test report

**Source baseline:** v18.8.0a full source archive (exactly the version the patch targets).

## Automated regression tests

- Command: `node --test tests/*.test.mjs`
- Results: **358 passed, 0 failed, 0 skipped**.
- JavaScript syntax: `node --check public/app.js` — **passed**.
- Added 6 release-specific tests for layout, existing button reuse, media-query behavior, panel dismissal, volume/mute display, release/deployment metadata.
- Existing version assertions were advanced to v18.8.0b; historical feature tests otherwise keep their prior checks.

## Isolated Chromium player smoke tests

Used the **actual** public player markup (`public/index.html`), full compiled app CSS (`public/style.css`), and player JS handler fragments extracted from `public/app.js`, with fixture song/lyrics data (not live network/audio).

| Viewport width | Expected | Actual |
| --- | --- | --- |
| 360px | Mobile player, six control slots, drawer, lyrics/queue toggles, muted speaker icon | PASS |
| 393px | Same, plus readable album art, bold title and artist row | PASS |
| 760px | Mobile cutoff; same controls and panel behavior | PASS |
| 761px | Desktop side-by-side controls; repeat/add in original control group | PASS |
| 1080px | Desktop player controls intact; speaker toggles mute | PASS |

- On mobile, the drawer opens above the player, showing the original Repeat and Add-to-Playlist buttons and reaction container.
- Lyrics and Up Next open and close via one tap on their main playback icons; their redundant mobile close headers are hidden.
- Mobile vertical volume popover opens from the speaker; adjusting volume to zero updates the icon to `#i-mute`.
- In a single Chromium session, live responsive transitions **393→761→393→1080→760** restored DOM parent positions correctly without duplicating controls.
- No uncaught browser script errors occurred in the isolated fixture.

## Safety / compatibility

- **Desktop rule untouched:** all new layout CSS is inside media queries at or below 760px; the shared DOM only moves original controls on mobile and restores them when returning to desktop.
- Existing Docker Compose service name, container name, volume/mount declarations, backend API, database code and music files unchanged.
- No migration or configuration changes.

## Limitations

- Browser navigation to the local test server was blocked in this environment. The browser checks used a self-contained, local WASP player fixture with production markup, CSS and the targeted handlers rather than the full app runtime.
- Live music streaming, authenticated playlists, peer sessions, Android Chrome and live ZimaOS deployment were **not** tested. Validate them after deployment.

## Packaging

- Update-only ZIP contains changed/new source files relative to the v18.8.0a archive, preserving relative paths.
- Full-source ZIP contains the complete WASP project including this report and v18.8.0b documentation.
- ZIP integrity validated; no files from the v18.8.0a full-source archive removed.
