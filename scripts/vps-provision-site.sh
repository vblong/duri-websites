#!/usr/bin/env bash
# Creates the Nginx virtual host and the HTTPS certificate for one salon. Idempotent.
#
# Installed on the VPS as /usr/local/sbin/duri-provision-site (owned by root, by vps-bootstrap.sh) and run
# by the deploy workflow through a narrow sudo rule. It can also be run by hand as root:
#
#   duri-provision-site <salon-slug> <domain> [more domains] [--email you@example.com]
#
# Exit codes: 0 done
#             3 DNS does not point to this server yet (the site is served over HTTP only for now)
#             4 no --email given, so no certificate was requested
#             1 error
#
# Every argument is validated because the deploy user may call this script as root.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run as root"

BASE=/var/www/duri-websites
slug=""
email=""
domains=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --email)
      [[ $# -ge 2 ]] || die "--email needs a value"
      email="$2"
      shift 2
      ;;
    -*) die "unknown option '$1'" ;;
    *)
      if [[ -z "$slug" ]]; then slug="$1"; else domains+=("$1"); fi
      shift
      ;;
  esac
done

[[ "$slug" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "usage: duri-provision-site <salon-slug> <domain> [more domains] [--email address]"
[[ ${#domains[@]} -ge 1 && ${#domains[@]} -le 4 ]] || die "give between 1 and 4 domains"
for d in "${domains[@]}"; do
  [[ "$d" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$ ]] || die "invalid domain '$d'"
done
if [[ -n "$email" && ! "$email" =~ ^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  die "invalid email address"
fi

[[ -f "$BASE/$slug/current/index.html" ]] || die "no deployed release for '$slug'; deploy it first"

conf="/etc/nginx/sites-available/${domains[0]}"

# A domain may only belong to one site.
for enabled in /etc/nginx/sites-enabled/*; do
  [[ -e "$enabled" ]] || continue
  [[ "$(readlink -f "$enabled")" == "$conf" ]] && continue
  for d in "${domains[@]}"; do
    if grep -qE "server_name[^;]*[[:space:]]${d//./\\.}[[:space:];]" "$enabled"; then
      die "$d is already configured in $enabled"
    fi
  done
done

if [[ -f "$conf" ]]; then
  # Never rewrite an existing file: certbot has added its TLS settings to it.
  grep -qF "root $BASE/$slug/current;" "$conf" || die "$conf exists but serves a different site"
  echo "Virtual host exists: $conf"
else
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
  echo "Virtual host created: $conf"
fi
nginx -t
systemctl reload nginx

# Certificate: skip when the existing one already covers every domain.
cert="/etc/letsencrypt/live/${domains[0]}/fullchain.pem"
covered=1
if [[ -s "$cert" ]]; then
  names="$(openssl x509 -in "$cert" -noout -ext subjectAltName 2>/dev/null || true)"
  for d in "${domains[@]}"; do
    grep -q "DNS:${d}\b" <<<"$names" || covered=0
  done
else
  covered=0
fi
if [[ $covered -eq 1 ]]; then
  echo "HTTPS certificate already covers: ${domains[*]}"
  exit 0
fi

# Let's Encrypt limits failed validations, so check DNS before asking.
server_ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") { print $(i + 1); exit }}')"
if [[ -n "$server_ip" ]]; then
  pending=()
  for d in "${domains[@]}"; do
    resolved=" $(getent ahostsv4 "$d" 2>/dev/null | awk '{print $1}' | sort -u | tr '\n' ' ')"
    [[ "$resolved" == *" $server_ip "* ]] || pending+=("$d")
  done
  if [[ ${#pending[@]} -gt 0 ]]; then
    echo "DNS of ${pending[*]} does not point to this server ($server_ip) yet."
    echo "The site is served over HTTP for now. Run the deploy again once DNS is updated."
    exit 3
  fi
fi

if [[ -z "$email" ]]; then
  echo "No email given, so no HTTPS certificate was requested."
  exit 4
fi

certbot_domains=()
for d in "${domains[@]}"; do certbot_domains+=(-d "$d"); done
certbot --nginx --non-interactive --agree-tos --redirect --expand -m "$email" "${certbot_domains[@]}"
echo "HTTPS enabled for: ${domains[*]}"
