#!/usr/bin/env bash
# Opt-in bare-metal WASP runtime. This is not a replacement for a proxy-only EC2.
set -euo pipefail
cd /opt/wasp/current
export WASP_RUNTIME=ubuntu
export WASP_APP_DIR=/opt/wasp/current
export MUSIC_SCAN_PATHS=${MUSIC_SCAN_PATHS:-/music}
export WASP_FOLDER_INDEX_CACHE=${WASP_FOLDER_INDEX_CACHE:-/var/lib/wasp/state/folder-index-v183.json}
node docker/write-dev-vars.mjs
export PEER_RELAY_ALIASES=${PEER_RELAY_ALIASES:-'{}'}
node docker/gateway.mjs & GATEWAY_PID=$!
./node_modules/.bin/wrangler dev -c wrangler.local.jsonc --ip 127.0.0.1 --port 8787 \
  --persist-to /var/lib/wasp/state --local --var 'WASP_RUNTIME:ubuntu' \
  --var "SCANNER_SECRET:${SCANNER_SECRET}" --var "PEER_ORIGIN_ALIASES:${PEER_RELAY_ALIASES}" \
  --var 'PEER_PLAY_SYNC:1' & WORKER_PID=$!
node docker/cron-poller.mjs & CRON_PID=$!
shutdown(){ kill "$GATEWAY_PID" "$WORKER_PID" "$CRON_PID" 2>/dev/null || true; wait || true; }
trap shutdown EXIT INT TERM
wait -n "$GATEWAY_PID" "$WORKER_PID" "$CRON_PID"
