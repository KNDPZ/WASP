# WASP v19.3.1h1 — Guest Worker and Profile Fixes

This update fixes ADS saves behind the Docker gateway with a session-bound admin token. The admin form separates unsaved file selections from saved settings and verifies the published /sw.js bytes on the current origin. One trusted external HTTPS tag can run directly after the opening head tag on guest player pages. Existing placements stay framed until you opt in.

Top public playlist contributors now appears only on Find users. Opening a member profile skips the ranking request and leaves search, playlists and listening history in place.

Upgrade from v19.3.1h0 with the root update or use the full source. No new flags, database migration or provider credentials are bundled. Keep the original provider file outside the repository. Read DEPLOYMENT-INSTRUCTIONS.md before enabling a head tag.

## Checklist and roadmap

- [x] Local guest, member, admin, proxy, profile, playlist and worker fixture checks. Regression run had 702 passes and 34 known failures.
- [ ] Preserve the prior image and settings. Verify the HTTPS domain, real provider approval, push delivery, sign-in suppression and playback in staging before rollout.
- [ ] Verify rollback and observe live health. Resume Radio and remaining catalogue work in 19.3.1i after h1 acceptance.

See RELEASE-CHECKLIST.md, VALIDATION-REPORT.md and ../../roadmap/V19-PROGRESS.md.
