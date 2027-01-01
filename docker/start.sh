#!/bin/sh
set -eu
# Generate a persistent per-installation scanner secret when none was supplied.
# Stored inside the local state volume; never modifies Cloudflare production.
if [ -z "${SCANNER_SECRET:-}" ]; then
  SECRET_FILE=/app/.wrangler/state/.scanner-secret
  mkdir -p /app/.wrangler/state
  if [ ! -s "$SECRET_FILE" ]; then
    node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" > "$SECRET_FILE"
    chmod 600 "$SECRET_FILE"
  fi
  SCANNER_SECRET=$(cat "$SECRET_FILE")
fi
export SCANNER_SECRET
# Opt out of optional local development explorer. This does not disable application logging.
export X_LOCAL_EXPLORER="${X_LOCAL_EXPLORER:-false}"
# Supply optional Spotify and metadata bindings through a private dev-vars file.
# Do not pass API credentials as command-line arguments or bake them into images.
node /app/docker/write-dev-vars.mjs
# Keep the JSON origin map intact. A shell parameter expansion containing a
# literal { default appends an extra } when the variable is already set.
PEER_ORIGIN_ALIASES="${PEER_RELAY_ALIASES:-}"
if [ -z "$PEER_ORIGIN_ALIASES" ]; then PEER_ORIGIN_ALIASES='{}'; fi
node /app/docker/gateway.mjs &
GATEWAY_PID=$!
npx wrangler dev -c wrangler.local.jsonc --ip 127.0.0.1 --port 8787 --persist-to /app/.wrangler/state --local --var "WASP_RUNTIME:docker" --var "WASP_DUPLICATE_WRITABLE_ROOTS:${WASP_DUPLICATE_WRITABLE_ROOTS:-}" --var "WASP_RECYCLE_FOLDER:${WASP_RECYCLE_FOLDER:-}" --var "WASP_RECYCLE_WRITABLE_ROOTS:${WASP_RECYCLE_WRITABLE_ROOTS:-}" --var "WASP_ADMIN_TRUSTED_ORIGINS:${WASP_ADMIN_TRUSTED_ORIGINS:-}" --var "SCANNER_SECRET:$SCANNER_SECRET" --var "PEER_ORIGIN_ALIASES:$PEER_ORIGIN_ALIASES" --var "PEER_PLAY_SYNC:${PEER_PLAY_SYNC:-1}" --var "WASP_BUILD_SHA:${WASP_BUILD_SHA:-}" --var "WASP_V19_FORCE_LEGACY:${WASP_V19_FORCE_LEGACY:-1}" --var "WASP_V19_PERF_ENABLED:${WASP_V19_PERF_ENABLED:-0}" --var "WASP_V19_QUERY_APIS:${WASP_V19_QUERY_APIS:-0}" --var "WASP_V19_SEARCH_APIS:${WASP_V19_SEARCH_APIS:-0}" --var "WASP_V19_FAST_HOME:${WASP_V19_FAST_HOME:-0}" --var "WASP_V19_GROUP_APIS:${WASP_V19_GROUP_APIS:-0}" --var "WASP_V19_PROGRESSIVE_BROWSE:${WASP_V19_PROGRESSIVE_BROWSE:-0}" --var "WASP_V19_PROGRESSIVE_GROUPS:${WASP_V19_PROGRESSIVE_GROUPS:-0}" --var "WASP_V19_HIVE_SEARCH:${WASP_V19_HIVE_SEARCH:-0}" --var "WASP_V19_BROWSER_DELTA_CACHE:${WASP_V19_BROWSER_DELTA_CACHE:-0}" --var "WASP_V19_NETWORK_POLISH:${WASP_V19_NETWORK_POLISH:-0}" --var "WASP_V19_COLLECTIONS:${WASP_V19_COLLECTIONS:-0}" --var "WASP_V19_RICH_DETAILS:${WASP_V19_RICH_DETAILS:-0}" --var "WASP_DOCKER_RESPONSE_CACHE:${WASP_DOCKER_RESPONSE_CACHE:-0}" --var "WASP_V19_PEER_BACKOFF:${WASP_V19_PEER_BACKOFF:-0}" --var "WASP_V19_PEER_RECOVERY:${WASP_V19_PEER_RECOVERY:-0}" --var "WASP_V19_HARDENING:${WASP_V19_HARDENING:-0}" --var "WASP_V19_INSTANT_LIBRARY:${WASP_V19_INSTANT_LIBRARY:-0}" --var "WASP_V19_RADIO:${WASP_V19_RADIO:-0}" --var "WASP_V19_FRONTEND_ASSETS:${WASP_V19_FRONTEND_ASSETS:-0}" --var "WASP_V19_FAST_HOME_RESILIENCE:${WASP_V19_FAST_HOME_RESILIENCE:-0}" --var "WASP_V19_PROGRESSIVE_DETAILS:${WASP_V19_PROGRESSIVE_DETAILS:-0}" &
WORKER_PID=$!
node /app/docker/cron-poller.mjs &
CRON_PID=$!
trap 'kill "$GATEWAY_PID" "$WORKER_PID" "$CRON_PID" 2>/dev/null || true' EXIT INT TERM
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
