# Deployment (GitHub Actions → VPS)

Each salon is a static site deployed to its own folder on a shared VPS. Nginx serves
`/var/www/duri-websites/<slug>/current`, a symlink to the newest release. Deployments are
atomic and the last 5 releases are kept for rollback.

```text
/var/www/duri-websites/be-nails/
├── releases/
│   ├── 20261213-124500-ab12cd3/
│   └── 20261213-131000-ef45gh6/
└── current -> releases/20261213-131000-ef45gh6
```

Workflows:

| File | Trigger | Purpose |
|---|---|---|
| `.github/workflows/ci.yml` | push to `main`, pull requests | validate, type-check and build **every** salon |
| `.github/workflows/deploy.yml` | manual (Actions tab) | build one salon and publish it, or roll back |

Deploys are manual on purpose. Do not point a real domain at a salon until its placeholder
content (legal pages, AI-generated images, missing contact data) has been replaced.

## 1. Put the repository on GitHub

Create an empty **private** repository on GitHub (no README/.gitignore), then:

```powershell
cd C:\Projects\duri-websites
git add -A
git status            # confirm no .env, node_modules or dist are staged
git commit -m "Initial Be Nails website"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

The CI workflow starts automatically on the first push.

## 2. Prepare the VPS (once)

**Quick path (Ubuntu/Debian):** `scripts/vps-bootstrap.sh` does steps 2 and 4 below plus Nginx, certbot,
firewall, fail2ban and automatic security updates. Create the deploy key first (step 3), then copy the
script to the server and run it as root:

```powershell
scp -i $HOME\.ssh\<your-admin-key> scripts\vps-bootstrap.sh scripts\vps-add-site.sh root@<VPS-IP>:/root/
```

```bash
# Windows saves files with CRLF line endings; bash needs LF.
sed -i 's/\r$//' /root/vps-bootstrap.sh /root/vps-add-site.sh
DEPLOY_PUBKEY='ssh-ed25519 AAAA... github-actions-duri-websites' bash /root/vps-bootstrap.sh
```

`DEPLOY_PUBKEY` is the content of `duri_deploy.pub`. The script is idempotent and does not touch your
SSH daemon settings. If you use it, skip the manual commands below and continue with step 4.

Manual equivalent, as a sudo-capable user:

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo mkdir -p /var/www/duri-websites
sudo chown -R deploy:deploy /var/www/duri-websites
sudo -u deploy mkdir -p /home/deploy/.ssh
sudo -u deploy chmod 700 /home/deploy/.ssh
```

The deploy user only needs `bash`, `tar` and write access to `/var/www/duri-websites`.
No sudo rights are needed because Nginx does not need a reload when content changes.

## 3. Create a dedicated SSH key (once)

On your PC (PowerShell). Use a key that is only used for this deployment:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\duri_deploy -C "github-actions-duri-websites" -N '""'
Get-Content $HOME\.ssh\duri_deploy.pub
```

On the VPS, add the public key to `/home/deploy/.ssh/authorized_keys`, prefixed with `restrict`
(disables port/agent/X11 forwarding and PTY):

```text
restrict ssh-ed25519 AAAA...your-public-key... github-actions-duri-websites
```

```bash
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

Test from your PC: `ssh -i $HOME\.ssh\duri_deploy deploy@<VPS-IP> "echo ok"`.

## 4. Pin the VPS host key (once)

Get the host key line:

```powershell
ssh-keyscan -t ed25519 <VPS-IP>
```

Verify it is really your server by comparing the fingerprint on the VPS:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Keep the `ssh-keyscan` output line for the `VPS_KNOWN_HOSTS` secret. Deployments refuse to
connect to a host whose key does not match (`StrictHostKeyChecking=yes`).

## 5. Add GitHub secrets (once)

Repository → **Settings → Environments → New environment** → name it `production`
(optionally add *Required reviewers* for an approval step). Add these **environment secrets**:

| Secret | Value |
|---|---|
| `VPS_HOST` | VPS IP address or hostname |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | full contents of `duri_deploy` (the **private** key, including BEGIN/END lines) |
| `VPS_KNOWN_HOSTS` | the `ssh-keyscan` line from step 4 |
| `VPS_PORT` | optional, only if SSH is not on port 22 |

Optional environment **variable** `VPS_BASE_PATH` (default `/var/www/duri-websites`).

Never commit the private key or paste it anywhere else.

## 6. First deployment

GitHub → **Actions → Deploy → Run workflow** → salon `be-nails`, action `deploy`.

The workflow installs dependencies, runs `validate` and `check`, builds
`dist/<slug>/`, uploads it to `releases/<timestamp>-<sha>/`, verifies `index.html` exists,
and only then switches `current` to the new release.

## 7. Nginx and HTTPS (once per salon)

Point the domain's `A` record (and `www`) to the VPS, deploy once (step 6), then on the VPS:

```bash
CERTBOT_EMAIL=you@example.com bash /root/vps-add-site.sh be-nails benails.de www.benails.de
```

This creates the Nginx virtual host and requests the Let's Encrypt certificate (leave out
`CERTBOT_EMAIL` to create the vhost only). Manual equivalent: create
`/etc/nginx/sites-available/benails.de`:

```nginx
server {
    listen 80;
    server_name benails.de www.benails.de;

    root /var/www/duri-websites/be-nails/current;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    # Astro emits content-hashed files here.
    location /_astro/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/benails.de /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d benails.de -d www.benails.de
```

Verify: `curl -I https://benails.de`.

## Rolling back

**Actions → Deploy → Run workflow** → same salon, action `rollback`. `current` moves to the
previous release instantly. Running it again moves one release further back.

## Adding another salon

1. Add `salons/<slug>/config.ts` and `assets/` (copy `be-nails` and edit).
2. Push — CI builds it together with the other salons.
3. Create the Nginx vhost, DNS record and certificate (step 7).
4. Run **Deploy** with the new slug.

No VPS user, key or secret changes are needed per salon.

## Notes

- Deploys for the same salon are serialized by a concurrency group; different salons can deploy in parallel.
- `scripts/remote-release.sh` runs on the VPS (streamed over SSH, nothing to install there). It validates
  slugs and release IDs and refuses to activate a release without `index.html`.
- Not covered yet: scheduled rebuilds for price/Instagram refreshes (needs the Duri Booking API contract
  and Meta authorization) and a post-deploy HTTP smoke test.
