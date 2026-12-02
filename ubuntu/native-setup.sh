#!/usr/bin/env bash
# Explicitly opt-in install; run on a dedicated Ubuntu host. No Docker involved.
# Prerequisites: Ubuntu 24.04+, Node.js >=22, npm, internet access to GitHub.
set -euo pipefail
if [ "$(id -u)" -ne 0 ]; then echo 'Run with sudo.' >&2;exit 1;fi
if ! command -v node >/dev/null;then echo 'Install Node.js 22 or later before continuing.' >&2;exit 1;fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 22 ];then echo 'Node 22 or later is required.' >&2;exit 1;fi
if [ -e /opt/wasp/current ] || [ -e /opt/wasp/repo ];then echo 'WASP is already installed: refusing to overwrite an existing installation.' >&2;exit 1;fi
apt-get update && apt-get install -y git nginx ca-certificates
id wasp >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/wasp --shell /usr/sbin/nologin wasp
install -d -o wasp -g wasp -m 750 /opt/wasp /opt/wasp/releases /var/lib/wasp /var/lib/wasp/state
install -d -o wasp -g wasp -m 750 /music /data/uploads || true
install -d -m 750 /etc/wasp
# Preserve the legacy Docker gateway's private-state paths on this native host.
install -d -o wasp -g wasp -m 750 /app /app/.wrangler
ln -s /var/lib/wasp/state /app/.wrangler/state
runuser -u wasp -- git clone --depth=1 --branch=main https://github.com/KNDPZ/WASP.git /opt/wasp/repo
SHA=$(runuser -u wasp -- git -C /opt/wasp/repo rev-parse HEAD)
runuser -u wasp -- git -C /opt/wasp/repo worktree add --detach "/opt/wasp/releases/$SHA" "$SHA"
cd "/opt/wasp/releases/$SHA"
runuser -u wasp -- npm install --include=dev --no-audit --no-fund
runuser -u wasp -- node scripts/build-docs.mjs
ln -s "/opt/wasp/releases/$SHA" /opt/wasp/current
if [ ! -f /etc/wasp/wasp.env ];then
  SECRET=$(openssl rand -hex 32)
  UPDATER=$(openssl rand -hex 32)
  printf 'SCANNER_SECRET=%s\nWASP_NATIVE_UPDATE_SECRET=%s\nWASP_RUNTIME=ubuntu\nWASP_APP_DIR=/opt/wasp/current\nMUSIC_SCAN_PATHS=/music\nWASP_FOLDER_INDEX_CACHE=/var/lib/wasp/state/folder-index-v183.json\n' "$SECRET" "$UPDATER" > /etc/wasp/wasp.env
  chown root:wasp /etc/wasp/wasp.env && chmod 640 /etc/wasp/wasp.env
fi
cp /opt/wasp/current/ubuntu/wasp-native.service /etc/systemd/system/
# Privileged updater code is copied to a ROOT-OWNED fixed path rather than
# executed from the WASP application's writable release tree.
install -o root -g root -m 0644 /opt/wasp/current/ubuntu/native-update-agent.mjs /usr/local/lib/wasp-native-updater.mjs
cp /opt/wasp/current/ubuntu/wasp-native-updater.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now wasp-native wasp-native-updater
cat <<MSG
Installed native WASP at /opt/wasp/current, commit $SHA
Loopback app: http://127.0.0.1:8788/
Run Nginx on port 80 using ubuntu/proxy-only/upstream-local.conf only if you
intend to publish this independent Ubuntu WASP rather than proxy ZimaOS.
GitHub update button appears under Admin -> General settings -> Release Updates.
MSG
