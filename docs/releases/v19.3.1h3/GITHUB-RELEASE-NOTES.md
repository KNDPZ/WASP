# WASP v19.3.1h3 — Guest Notice Refresh

After signing in, guests are advised to refresh the page to clear any remaining ads. The free-registration notice now has a slightly wider panel, a 2px red border and a circular red close button at the upper-right corner. Register and Sign in stay together under the message. Small screens retain room for the close button.

Upgrade directly from h1. The h2 login reload was skipped by request. No changes to sessions, provider settings, worker storage or playback.

## Checklist and roadmap

- [x] Local 360px and 1100px browser checks, close button hit test and h1 to h3 worker storage test passed.
- [x] No new regression failures. The 34 known failures remain.
- [ ] Preserve state and previous image. Verify the guest notice, login and worker hash after deployment. See RELEASE-CHECKLIST.md and DEPLOYMENT-INSTRUCTIONS.md.
- [ ] Continue with 19.3.1i Radio after acceptance. See ../../roadmap/V19-PROGRESS.md.
