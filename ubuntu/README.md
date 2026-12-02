# WASP on AWS: choose ONE deployment role

**Recommended for the ZimaOS migration: proxy-only EC2.** Do not install a
second independent WASP application just to forward its UI and audio. Your home
ZimaOS stays authoritative for accounts, playlists, music, analytics and
updates. Bridge 2 already forwards `172.31.8.173:8083` to ZimaOS via Tailscale.

## A. Proxy-only EC2 (recommended)

1. Confirm the private network is permitted to connect to the prospective EC2
   public IP on TCP **80**. A private network's web filter may refuse the IP
   regardless of our AWS/Nginx settings. Do not use this setup to bypass an
   organization's access policies.
2. Create Ubuntu EC2 in the **same VPC**, preferably the same AZ, as Bridge 2.
   Select the smallest AWS Free Tier-eligible type *only if your account actually
   has remaining eligibility/credits*. Another EC2 instance is not automatically
   free. Budget for EBS, outbound data transfer, and public IPv4 as applicable.
3. AWS new EC2 security group: allow inbound TCP 80 **only from authorized user
   source networks**; allow SSH only from your admin IP or preferably SSM.
   Bridge 2 security group: allow TCP 8083 from the NEW EC2's security group.
   Do not change existing bridge listeners 8081 and 8082.
4. On new EC2: `sudo apt-get update && sudo apt-get install -y nginx`.
   Test `curl -I --noproxy '*' http://172.31.8.173:8083/` and confirm 200.
5. Back up the stock Nginx default site and disable it; install
   `ubuntu/proxy-only/upstream-home.conf` as
   `/etc/nginx/conf.d/wasp-home.conf`. Run `sudo nginx -t && sudo systemctl reload nginx`.
6. Visit `http://<NEW_EC2_PUBLIC_IP>/` from an authorized client and test UI,
   authentication and **actual audio Range/206** playback. Test with a small
   file before retiring AWS Docker. Set Cloudflare/WASP origin settings only
   if they explicitly require the public hostname. All WASP app upgrades remain
   on ZimaOS via GitHub Actions/Portainer **Pull and redeploy**.

There is intentionally **no GitHub update button on this proxy-only host**:
Nginx has no WASP application code to pull. If you would rather avoid the new
EC2's cost, use an approved TCP 80 listener on Bridge 2 itself after backing up
its existing port-80 configuration.

**Security:** HTTP on port 80 does not encrypt sessions. Prefer an HTTPS
hostname and a certificate for authentication. If HTTP is your only authorized
option, tightly restrict access and don't put administrative credentials over
untrusted networks.

## B. Actual bare-metal native-Ubuntu WASP (optional, separate installation)

This deploys a **separate full WASP instance** with its own local Wrangler
D1/R2 state. It is NOT a transparent copy of the ZimaOS instance, and running
its own backend makes it more resource-intensive than option A.

Prerequisites: Ubuntu 24.04+, Node.js 22+, npm, GitHub access, sufficient disk,
Nginx, and an admin who has changed WASP's default password. `sudo bash
ubuntu/native-setup.sh` installs into `/opt/wasp`, with persistent database and
object state under `/var/lib/wasp/state`. Its `wasp-native` service runs the
local Wrangler Worker, gateway and cron poller. Configure Nginx with
`ubuntu/proxy-only/upstream-native-local.conf` **instead of** the home proxy
config. Avoid running both server blocks on TCP 80.

Only on this native installation, **Admin → General settings → Release Updates**
shows **Update this Ubuntu WASP from GitHub**. The control requires an actual
admin session, a same-origin JSON POST, and an independent secret for a
loopback-only root-owned updater agent. Its privileged entrypoint is copied to
`/usr/local/lib/wasp-native-updater.mjs`, outside the webapp-owned tree. It is pinned to `https://github.com/KNDPZ/WASP`
`main` with no admin-supplied shell commands, URLs or paths. It stages a Git
worktree, installs dependencies, tests JavaScript syntax, atomically replaces a
symlink, restarts `wasp-native`, and automatically restores the prior symlink if
the local HTTP health check fails. The server temporarily restarts; check the
Admin status. The agent does not migrate existing databases, override package
secrets or update remote ZimaOS containers. If both update and rollback fail,
restore `/opt/wasp/current` from the previous release and inspect `journalctl`.

The native mode is opt-in and *not* recommended for your planned proxy-only AWS
server. It is not a formally supported production replacement for Cloudflare
Workers/Docker; load-test it and confirm API and persistent-state behavior
before relying on it.

Useful checks:

```
sudo systemctl status wasp-native wasp-native-updater
sudo journalctl -u wasp-native -n 80 --no-pager
sudo curl -I http://127.0.0.1:8788/
sudo ss -lntp | grep -E ':(80|8788|8799)'
```
