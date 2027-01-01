# Deploy h3 directly over h1

1. Save the current image or Git revision, Portainer settings and a consistent backup of the existing state. Keep the original provider download as a backup. Use a maintenance window to avoid interrupting listeners.
2. Overlay the extracted update on the h1 repository root or use the full source. Skip h2. Rebuild and redeploy in the same Portainer stack with the same mounts, database configuration and flags.
3. Preserve wasp_wasp-v16-local-state at /app/.wrangler/state on this installation. The ADS upload is saved with the tags in the D1 settings row website_guest_ads_h0. The public/sw.js file in Git is a fallback. Do not replace it with the uploaded worker. A new stack name can select a fresh volume. If settings disappear, inspect the mount before saving over anything.
4. Check the current volume and public delivery. Keep --expect-push only when guest ads, the worker and head placement are enabled.

```bash
sudo docker inspect wasp-v16-staging --format '{{range .Mounts}}{{println .Name .Destination}}{{end}}'
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-community-check.py --expect-push --base https://nullsec.site
```

5. Compare the worker size and SHA-256 with the pre-update reading. Open a fresh guest tab and check border, close, registration and login on phone and desktop. Dismissal persists for the tab session. Smoke test playback.
6. For rollback redeploy the saved h1 image or revision with the same state volume. No database rollback is required.
