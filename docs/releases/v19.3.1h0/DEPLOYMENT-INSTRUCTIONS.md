# Deploy v19.3.1h0 from v19.3.1h

1. Keep a copy of the original provider sw.js and tag from the provider dashboard or your current repository before overlaying the package. The update includes a different public/sw.js which serves as the WASP session-aware adapter. Upload the original provider file inside ADS settings. Uploading the WASP adapter into itself would create a recursive import.
2. Apply the changes-only ZIP to the accepted v19.3.1h tree, or use the full source as an alternative. Check local differences against UPDATE-MANIFEST.json, especially public/index.html, public/sw.js and the generated frontend manifest. Remove previously hard-coded ad scripts and legacy ad-worker registration snippets from both delivery variants. A hard-coded tag operates outside the new session gate. Preserve personal settings, first-party slides, library flags, Docker mounts and ports. Use a test branch and isolated staging volume or a maintenance window. Record the h image and back up settings before rollout.
3. Upload extracted files at the GitHub repository root and rebuild the Portainer stack. The public endpoint should report 19.3.1h0. Keep WASP_V19_INSTANT_LIBRARY=1 and the existing collection flags. No additional environment variables.
4. In /admin#settings/ads, add a name and paste the provider's website script tag or import its .js or HTML file. Upload the original provider worker only when required. The dashboard supports up to 12 placements. Save with Enable guest ads checked. The logged-in suppression checkbox is locked on to enforce the account rule. The free-registration notice is on by default. Use the HTTPS public origin for service-worker formats. A guest’s browser controls notification permissions.
5. Verify the deployed endpoints locally and through the public origin.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-community-check.py &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-community-check.py --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py on
```

6. In a fresh private browser with provider requests permitted, check the real guest ad impression and notice. Sign in while audio plays. Check the page and another open tab for ad removal, and verify a new user and admin navigation loads zero provider tags. Verify push subscription removal, foreground and background suppression, dashboard verification and actual provider reporting. For display-only tags the frame uses an opaque origin. Uploading a service worker enables same-origin provider compatibility and requires a trusted vendor. Providers needing direct access to the top page or exact root worker file contents require individual compatibility verification. Existing popups and past notifications have their own browser lifecycle.
7. Compare Find users with public counts in admin. Verify a ranked member appears in search and opens the right profile. Verify Newest first on pages one and two of Server playlists, Users playlists, a private playlist exclusion, clickable owner and tile playback after delayed artwork on desktop and mobile.

Disable monetization immediately by clearing Enable guest ads and saving. Reload guest tabs for existing in-page placements to clear. Before an image rollback, disable the provider, clear the site's guest ad worker/subscription in the test browser and restore the previous image/configuration. Preserve state and volumes.
