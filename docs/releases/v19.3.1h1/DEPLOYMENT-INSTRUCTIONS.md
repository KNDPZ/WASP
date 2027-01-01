# WASP v19.3.1h1 staging and acceptance

1. Keep your original provider sw.js and tags separately. Preserve your h0 Git revision, stack settings, persistent volume backups and current image. Use isolated staging or a maintenance window to avoid interrupting listeners. Do not run two writers against the same state.

```bash
sudo docker image tag "$(sudo docker inspect wasp-v16-staging --format '{{.Image}}')" wasp-v16:rollback-19.3.1h0
```

2. Overlay the extracted update on the matching h0 repository root or use the full source. Check custom changes against UPDATE-MANIFEST.json. Include both Wrangler configs, src, public, scripts and generated assets. Keep the supplied public/sw.js fallback. Remove earlier manually embedded provider tags or registrations. Rebuild from the new commit in Portainer with the same flags, mounts and ports. Preserve existing local state. Purge stale proxy copies of /, /index.html and /sw.js if cached. Forward cookies, Service-Worker and Sec-Fetch headers.
3. Open https://nullsec.site/admin#settings/ads and refresh once. A failed h0 save may have stored nothing. Select the provider's original sw.js again. Paste the matching external Push script exactly as issued, check Guest page head on that row only, and leave Joyful and other scripts framed. Turn on guest ads and save. Look for the byte-match confirmation. A selected file or an HTTP 200 alone is insufficient.
4. Run these read-only probes after saving. Compare the printed SHA-256 and size locally and publicly with the original download. The screenshot showed 156 bytes. The dashboard may issue a different file later.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-community-check.py --expect-push &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-community-check.py --expect-push --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py on
```

5. In a fresh signed-out HTTPS browser check View Source for exactly one Push tag immediately after <head>. Inspect /sw.js as a download. Normal downloads return the uploaded bytes. Browser service worker installation adds the WASP push guard and uses the same uploaded provider code. Signed installs retire the worker. The guard checks eligibility before delivery. A provider requiring an entirely unmodified runtime may need further integration. Use a normal test profile for push permission and registration. In DevTools check the active root registration and any blocked imports. If needed, clear only the old /sw.js registration in that test browser, reload and retry. Run Monetag's installation check on the exact registered HTTPS domain.
6. Verify guest notice, sign-in while playing, second-tab cleanup, no new provider tags on member/admin page loads, no signed-in push and actual impressions. Head scripts are trusted third-party code with page access. Removing a script element cannot undo all previously executed code. Reload after sign-in to test a clean session. Leave head placement off if this is unacceptable.
7. Open /#profile/discover, search for a ranked name and open it. Check that search and public profile remain, without a contributor section or new contributor request. Back should restore the list. Test Server and Users playlists and play after artwork loads.

## Rollback

Disable guest ads and save before reverting. Refresh guest tabs and remove test push subscriptions. Restore the h0 Git revision or redeploy the tagged h0 image without rebuilding over it, preserving volumes and stack settings. Restore the recorded h0 placements through settings before enabling ads again. Do not roll back music data. Check /api/version, login, playback and container health.
