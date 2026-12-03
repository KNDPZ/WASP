# WASP v18.5.0a — Search Performance Optimization · Sidebar Marquee

**Release title:** `WASP v18.5.0a — Search Performance Optimization (Sidebar Marquee)`

The first minor follow-up to v18.5.0 adds a compact, single-line scrolling release announcement above the public sidebar credits separator. The marquee displays the installed release identifier together with the **Search Performance Optimization** release title.

### What changed
- Compact marquee above the existing sidebar credits and branding, visible in the expanded layout.
- Automatically hidden in collapsed desktop navigation; responsive behavior preserved.
- Scrolling pauses when hovered and respects reduced-motion preferences.
- Accessible full release text in the label and title tooltip.
- Version display and frontend cache-busting updated to `18.5.0a`; corrected the admin build label to `Search Performance Optimization`.

### Compatibility
- UI-only update from exact **v18.5.0**; no database migration or new dependency.
- No search, playback, federation, playlist, telemetry, data, or admin settings behavior changed.
- Existing BBCode sidebar credits are preserved.

### Installation
- Use the update-only ZIP **only** on exact v18.5.0; otherwise use the full source package (back up and preserve persistent state).
- Rebuild/redeploy Docker or Cloudflare Worker from the updated source. Refresh the browser to receive new HTML/CSS/JS.
- Check expanded/collapsed sidebar, reduced-motion preference, and persistent music playback.

**Tests:** automated tests and source/package integrity verification documented in the included test report. Live-browser and production validation have not been performed.

**Deployment:** No GitHub push or live server changes were made.
