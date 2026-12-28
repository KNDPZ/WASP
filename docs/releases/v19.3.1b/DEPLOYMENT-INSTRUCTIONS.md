# WASP v19.3.1b Portainer deployment

## Prepare

1. Record the Git revision, stack YAML, private environment and previous image ID. Retain a verified backup of the current state volume and a restorable image. Do not upload secrets or live data.
2. Extract the update ZIP over the exact v19.3.1a source, or use the full ZIP in a clean tree. Upload contents at repository root. Keep package.json next to Dockerfile. Review docs/releases/v19.3.1b/UPDATE-MANIFEST.json. Preserve local deployment overrides.
3. Check GitHub for scripts/frontend-media, scripts/build-frontend.mjs, public/wasp-static (five files), src/frontend.js and src/frontend-manifest.js. If the web upload omits .env.example, edit it manually to retain each of these lines once. Check validation on the new commit.

```env
WASP_V19_NETWORK_POLISH=0
WASP_V19_FAST_HOME_RESILIENCE=0
WASP_V19_FRONTEND_ASSETS=0
```

## Deploy with the new option off

In Portainer → Stacks → wasp retain the existing mounts, ports, container name and service. Preserve wasp_wasp-v16-local-state at /app/.wrangler/state, all music roots, uploads, certs and recycle paths. Keep the working configuration including force legacy 0, network polish 1 and Fast Home resilience 1. Keep grouped APIs as configured. The template defaults above do not replace the active settings.

Confirm the WASP service environment mapping exists in the stack YAML. For a manually maintained stack add this line alongside the other flags.

```yaml
      WASP_V19_FRONTEND_ASSETS: ${WASP_V19_FRONTEND_ASSETS:-0}
```

Set the stack variable WASP_V19_FRONTEND_ASSETS to 0. Pull the intended commit, rebuild the image from that revision and redeploy. An old local image with the same tag will not pick up source changes. Docker runs the asset build after copying public. A separate Worker deployment must use the correct account and bindings and run the frontend build after version sync. No SQL or volume changes are required.

Run on ZimaOS once the service responds. The check expects this instance's existing enabled features.

```bash
sudo docker inspect wasp-v16-staging --format 'Image={{.Image}} Status={{.State.Status}} Restarts={{.RestartCount}} OOM={{.State.OOMKilled}}'
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py http://127.0.0.1:80 off
sudo docker stats wasp-v16-staging --no-stream
```

## Activate and compare

After the disabled check and normal playback pass, change only WASP_V19_FRONTEND_ASSETS to 1 and redeploy. Run both checks.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py http://127.0.0.1:80 on
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-delivery-check.py https://nullsec.site on
```

Compare https://nullsec.site/?wasp_assets=0#home and https://nullsec.site/#home in matched sessions. Use the same account, network and empty test queue. Collect five cold and five normal returning loads per mode with browser caching enabled for returning loads. Use separate test profiles to avoid clearing real user data. Run scripts/v19-delivery-sample.js in DevTools after each load. Compare median HTML completion, first paint, first API, bootstrap-ready, requests and transferred bytes. Verify no unintended full catalogue, stale permissions or playback disruption. Inspect Network for X-WASP-Frontend bundle on the optimized HTML and immutable on the five fingerprinted files. On a disposable test profile block only the fingerprinted startup script and check that the original frontend opens once. Remove blocking afterwards.

## Bridge follow-up

No EC2 changes are included. Compare public and direct timings separately. Review negotiated HTTP protocol, connection reuse, Nginx request time and upstream header and response time. Evaluate HTTP/2 on a test listener if supported. Preserve origin cache rules and gzip. Avoid blanket caching of HTML, API, login, private artwork and streaming responses. Compare bridge results before making further changes.

## Rollback

For an immediate browser bypass open /?wasp_assets=0#home. For stack rollback set WASP_V19_FRONTEND_ASSETS=0 and redeploy. Run the off check, reload Home and verify playback and HIVE. If needed restore the saved v19.3.1a image and stack with the same volumes and verify its version separately. No database reversal is needed. Preserve recordings of any unexpected errors.
