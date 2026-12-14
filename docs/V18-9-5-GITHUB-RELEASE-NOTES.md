# WASP v18.9.5 — Featured Slides Marque

Adds a configurable caution-tape marquee to WASP Home without changing the existing featured carousel, audio playback, or music scanning.

## New

- Marque section under Admin → Settings → Featured Slides.
- Disabled by default; enable with a checkbox.
- Select Top or Bottom placement relative to the Featured Slides carousel.
- Configure repeating announcement text, background color (caution yellow by default), and text color (black by default).
- Fixed Poppins SemiBold typography, continuous scrolling effect, subtle shadow, responsive sizing, and reduced-motion support.
- Settings persist through the existing Featured Slides settings API. No database migration.
- Static HTML label, asset cache keys, and package metadata updated to v18.9.5. **The installed-version API additionally requires updating two constants in `src/index.js` before deployment.**

## Compatibility

- Based on the available v18.9.4a HTML entry points. Preserve newer GitHub changes in any comparison.
- No changes to `public/app.js`, `public/admin.js`, music scanning, HIVE telemetry, SHA-256 fallback, music storage, user accounts, or playlists.
- Existing Featured Slides code and settings remain in place.
- Rebuild/redeploy required for the live site; keep Docker volumes and music mounts.

## Verification

- Five focused Node.js unit tests passed; three new module syntax checks passed; ZIP integrity verified.
- Browser smoke test could not run in the restricted execution environment. Live deployment not tested.
