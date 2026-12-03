# WASP v18.5.0a — Sidebar Release Marquee

**Displayed release label:** `WASP v18.5.0a — Search Performance Optimization`

## Changes
- Adds a small, single-line horizontal scrolling release label immediately above the existing credits divider on the expanded public sidebar.
- Preserves custom admin-edited BBCode credits and branding, all navigation links, and the sticky player.
- Keeps the release label anchored to the bottom of the sidebar, even when no custom credits are configured.
- Hides the label when the desktop sidebar is collapsed; retains the existing responsive mobile layout.
- Honors `prefers-reduced-motion` by displaying the label without animation. Hovering pauses scrolling, and the full label is available as a tooltip/accessible name.
- Synchronizes `package.json`, public asset query strings and admin version API with v18.5.0a. The admin version label now correctly identifies the v18.5 release family as **Search Performance Optimization**.

## Compatibility and deployment
- A minor, visual-only follow-up to **exact v18.5.0**. The search performance work in v18.5.0 remains unchanged.
- No database migrations, new dependencies, or changes to storage, music, accounts, playlists, search behavior, peer relay, or playback.
- For an update-only deployment, copy the patch files over v18.5.0 and rebuild/redeploy your app or Worker. Preserve volumes, secrets, and data. Do not apply this patch directly to v18.4.0m; upgrade to v18.5.0 first or use the complete v18.5.0a source package.
- The full release label is `WASP v18.5.0a — Search Performance Optimization`. The GitHub release highlights the new sidebar marquee.
- Check the expanded sidebar, collapsed sidebar, mobile layout, reduced-motion setting, and that music continues playing while browsing.

**Deployment status:** Packages built locally. No live instances or GitHub repositories were modified.
