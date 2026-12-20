#!/usr/bin/env bash
# One-time setup of an Ubuntu/Debian VPS that hosts static salon websites.
# Safe to re-run. Run as root:
#
#   DEPLOY_PUBKEY='ssh-ed25519 AAAA... github-actions-duri-websites' bash vps-bootstrap.sh
#
# It installs Nginx + certbot, enables the firewall and automatic security updates,
# and creates the restricted "deploy" user that GitHub Actions connects as.
# It does NOT change your SSH daemon settings, to avoid locking you out.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run as root"
. /etc/os-release
[[ "$ID" == "ubuntu" || "$ID" == "debian" ]] || die "Ubuntu/Debian only (found: $ID)"

BASE=/var/www/duri-websites
DEPLOY_USER=deploy
PUBKEY="${DEPLOY_PUBKEY:-}"

if [[ -n "$PUBKEY" && ! "$PUBKEY" =~ ^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp[0-9]+)\ [A-Za-z0-9+/=]+ ]]; then
  die "DEPLOY_PUBKEY does not look like a public key (use the contents of the .pub file)"
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Installing packages"
apt-get update
apt-get -y upgrade
apt-get -y install nginx certbot python3-certbot-nginx ufw fail2ban unattended-upgrades

echo "==> Enabling automatic security updates"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

echo "==> Creating deploy user and web root"
if ! id "$DEPLOY_USER" &>/dev/null; then
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
fi
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 755 "$BASE"
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 700 "/home/$DEPLOY_USER/.ssh"
auth="/home/$DEPLOY_USER/.ssh/authorized_keys"
touch "$auth"
chown "$DEPLOY_USER:$DEPLOY_USER" "$auth"
chmod 600 "$auth"
if [[ -n "$PUBKEY" ]]; then
  line="restrict $PUBKEY"
  grep -qxF "$line" "$auth" || echo "$line" >> "$auth"
  echo "Deploy key installed (restricted: no forwarding, no PTY)."
else
  echo "No DEPLOY_PUBKEY given. Add the key to $auth later (prefix it with 'restrict')."
fi

echo "==> Installing the site provisioner (nginx vhost + HTTPS, used by the deploy workflow)"
src="$(dirname "$(readlink -f "$0")")/vps-provision-site.sh"
if [[ -f "$src" ]]; then
  # Root-owned and not writable by the deploy user: it runs with root rights through sudo.
  sed 's/\r$//' "$src" > /usr/local/sbin/duri-provision-site
  chown root:root /usr/local/sbin/duri-provision-site
  chmod 755 /usr/local/sbin/duri-provision-site
  tmp="$(mktemp)"
  echo "$DEPLOY_USER ALL=(root) NOPASSWD: /usr/local/sbin/duri-provision-site *" > "$tmp"
  visudo -cf "$tmp" >/dev/null || die "generated sudoers rule is invalid"
  install -m 440 -o root -g root "$tmp" /etc/sudoers.d/duri-deploy
  rm -f "$tmp"
  echo "Installed /usr/local/sbin/duri-provision-site and /etc/sudoers.d/duri-deploy."
else
  echo "vps-provision-site.sh not found next to this script; the deploy workflow cannot set up domains until it is installed."
fi

echo "==> Configuring Nginx"
rm -f /etc/nginx/sites-enabled/default
cat > /etc/nginx/conf.d/00-hardening.conf <<'EOF'
server_tokens off;
EOF
# Unknown Host headers get no content instead of the first salon's site.
cat > /etc/nginx/sites-available/00-default-catchall <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}
EOF
ln -sfn /etc/nginx/sites-available/00-default-catchall /etc/nginx/sites-enabled/00-default-catchall
nginx -t
systemctl enable --now nginx
systemctl reload nginx

echo "==> Configuring firewall"
ssh_port="$(sshd -T | awk '/^port /{print $2; exit}')"
ssh_port="${ssh_port:-22}"
ufw allow "${ssh_port}/tcp"
ufw allow 'Nginx Full'
ufw --force enable

systemctl enable --now fail2ban
systemctl enable --now certbot.timer || true

echo
echo "==> Done. Summary"
ufw status | sed 's/^/  /'
sshd -T | grep -E '^(port|permitrootlogin|passwordauthentication) ' | sed 's/^/  sshd: /'
echo "  nginx: $(nginx -v 2>&1)"
echo
echo "Next: deploy a salon with the GitHub Actions Deploy workflow; it also sets up the domain and HTTPS."
