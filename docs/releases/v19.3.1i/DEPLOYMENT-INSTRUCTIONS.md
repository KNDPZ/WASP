# WASP 19.3.1i staging on ZimaOS

## Preserve the current install

Use a maintenance window or isolated staging with a separate state copy. Record the stack, Git revision, working image and volume configuration. Keep a consistent backup of the state. Preserve the existing port, mounts and working environment. Keep wasp_wasp-v16-local-state mounted at /app/.wrangler/state on this deployment. Check your running version before labeling the rollback image.

```bash
sudo docker inspect wasp-v16-staging --format 'Image={{.Image}}'
sudo docker image tag "$(sudo docker inspect wasp-v16-staging --format '{{.Image}}')" wasp-v16:before-radio-19.3.1i
```

Overlay the extracted update on the final h3 NOTICE repository root. With an older checkout use the full package and reconcile custom files. Commit on a staging branch. Rebuild the image from that commit in Portainer. Merge the new environment line into any custom Compose stack under the WASP service.

```yaml
      WASP_V19_RADIO: ${WASP_V19_RADIO:-0}
```

Keep WASP_V19_FORCE_LEGACY=0 and WASP_V19_INSTANT_LIBRARY=1 with existing Fast Home, HIVE search, progressive browsing, collections and rich details enabled. Preserve response-cache protection and observability settings.

## Disabled check

Start with WASP_V19_RADIO=0. After rebuilding, run the following on ZimaOS.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-radio-check.py off &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py on &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite
```

## Enabled check

Change only WASP_V19_RADIO to 1 and redeploy. The probe uses public metadata. Top songs may refresh the existing aggregate telemetry cache. Empty genre, decade or top results require a manual comparison with the available tags and listening history.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-radio-check.py on &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-radio-check.py on --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-health-sample.py &&
sudo docker inspect wasp-v16-staging --format 'Status={{.State.Status}} Restarts={{.RestartCount}} OOMKilled={{.State.OOMKilled}}'
```

## Browser acceptance

Open a fresh private window with Network recording. Navigate directly to https://nullsec.site/#radio and repeat from Home in a separate fresh session. Check that the diagnostics loader finishes and the builder appears. Generate by artist, multiple genres, a populated decade and Top songs. Verify track playback, Next, replay, custom count up to 100 and recovery after a failed selection. Try a HIVE track and an offline peer. As a member, save a generated station, reopen the playlist and check privacy and order. Verify h3 notice and signed-in UI.

Look for /api/v19/radio on generation and no exact /api/tracks, /api/playlists or /api/user-playlists catalogue requests during these flows. Inspect startup events for radio / bounded-builder and radio / station-ready. Check with a real saved queue separately. Legacy restoration can still occur for unresolvable queues. Record timings and any unexpected fallback.

## Rollback

For one tab compare /?wasp_radio=0#radio, which can download the legacy catalogue. To roll back the feature set WASP_V19_RADIO=0, redeploy and run the disabled probe. For image rollback restore the recorded stack and previous image without rebuilding over the rollback tag. Preserve volumes. Confirm version, login, playback and health.
