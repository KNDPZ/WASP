# WASP v18.10.5a — Boot Style Hotfix

This is a styling-only hotfix for WASP v18.10.5.

## Changed

- Removed the green gradient diagnostic background from the live boot trace.
- Restored a solid black boot-screen background behind the existing loading animation.
- Hid the visible scrollbar in the boot log while keeping the log auto-scrolling.
- Kept the existing animated loading icon, loading bar, stage text, and diagnostic behavior intact.

## Not changed

- No startup-loading logic was changed.
- No API routes, music scanning, playback, queue, profile, or account behavior were changed.
- No database migration or music rescan is required.

## Upgrade

Apply this update on top of **WASP v18.10.5**.

Upload the extracted update ZIP contents into the matching paths in the GitHub repository, commit, rebuild the Docker image, and redeploy.
