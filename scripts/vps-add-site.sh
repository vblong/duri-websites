#!/usr/bin/env bash
# Creates the Nginx virtual host (and optionally the HTTPS certificate) for one salon.
# Safe to re-run. Run as root on the VPS:
#
#   bash vps-add-site.sh be-nails benails.de www.benails.de
#   CERTBOT_EMAIL=you@example.com bash vps-add-site.sh be-nails benails.de www.benails.de
#
# With CERTBOT_EMAIL set, a Let's Encrypt certificate is requested. This only works after the
# domain's DNS A record points to this server. Deploy the site once first so "current" exists.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run as root"

slug="${1:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "usage: vps-add-site.sh <salon-slug> <domain> [more domains]"
shift
[[ $# -ge 1 ]] || die "give at least one domain"
domains=("$@")
for d in "${domains[@]}"; do
  [[ "$d" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]] || die "invalid domain '$d'"
done

BASE=/var/www/duri-websites
conf="/etc/nginx/sites-available/${domains[0]}"

install -d -o deploy -g deploy -m 755 "$BASE/$slug"

cat > "$conf" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${domains[*]};

    root $BASE/$slug/current;
    index index.html;

    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    gzip on;
    gzip_types text/css application/javascript image/svg+xml application/xml text/plain;

    location / {
        try_files \$uri \$uri/ =404;
    }

    # Astro emits content-hashed files here.
    location /_astro/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header X-Content-Type-Options "nosniff" always;
    }
}
EOF

ln -sfn "$conf" "/etc/nginx/sites-enabled/${domains[0]}"
nginx -t
systemctl reload nginx
echo "Virtual host created for: ${domains[*]}"

certbot_args=()
for d in "${domains[@]}"; do certbot_args+=(-d "$d"); done

if [[ -n "${CERTBOT_EMAIL:-}" ]]; then
  certbot --nginx --non-interactive --agree-tos --redirect -m "$CERTBOT_EMAIL" "${certbot_args[@]}"
else
  echo "HTTPS not configured yet. Once DNS points here, run:"
  echo "  certbot --nginx --redirect ${certbot_args[*]}"
fi
