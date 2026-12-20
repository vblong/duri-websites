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
scp -i $HOME\.ssh\<your-admin-key> scripts\vps-bootstrap.sh scripts\vps-provision-site.sh root@<VPS-IP>:/root/
```

```bash
# Windows saves files with CRLF line endings; bash needs LF.
sed -i 's/\r$//' /root/vps-bootstrap.sh /root/vps-provision-site.sh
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

## 7. Domain and HTTPS (automatic, once per salon)

The **Deploy** workflow sets up the domain itself. After uploading the release it runs
`/usr/local/sbin/duri-provision-site` on the VPS, which

- creates the Nginx virtual host for the `domain` in `salons/<slug>/config.ts` (and `www.<domain>` for a
  bare domain such as `benails.de`),
- requests the Let's Encrypt certificate and enables the HTTP → HTTPS redirect.

It is idempotent: on later deploys it changes nothing. It never rewrites an existing vhost (certbot has
edited it), refuses a domain that already belongs to another site, and validates every argument.

What you do:

1. **Install the provisioner on the VPS** (once). `vps-bootstrap.sh` does this; on a server that was
   bootstrapped earlier, copy the new scripts and run the bootstrap again (it is safe to repeat):

   ```powershell
   scp -i $HOME\.ssh\<your-admin-key> scripts\vps-bootstrap.sh scripts\vps-provision-site.sh root@<VPS-IP>:/root/
   ```
   ```bash
   sed -i 's/\r$//' /root/vps-bootstrap.sh /root/vps-provision-site.sh
   bash /root/vps-bootstrap.sh
   ```

   This installs the script as a root-owned file and adds `/etc/sudoers.d/duri-deploy`, which lets the
   `deploy` user run **only that script** with sudo. The script is deliberately not uploaded by the
   workflow: if CI could overwrite a script that runs as root, `deploy` would effectively be root.

2. **Add the variable `CERTBOT_EMAIL`** (Settings → Secrets and variables → Actions → Variables, or on the
   `production` environment): the address Let's Encrypt uses for expiry notices.

3. **Point DNS at the VPS**: an `A` record for the domain and for `www` (remove old `AAAA` records).

4. **Run Deploy.** Order does not matter: if DNS is not ready yet the run ends with a warning
   ("DNS ... does not point to the VPS yet"), the site is reachable over HTTP, and you simply run Deploy
   again once DNS has propagated. DNS is checked first so failed attempts do not eat into Let's Encrypt's
   rate limits.

Verify: `curl -I https://benails.de` (200) and `curl -I http://benails.de` (301 to HTTPS). Certificates
renew automatically (`certbot.timer`); test with `sudo certbot renew --dry-run`.

Manual use (as root on the VPS): `duri-provision-site be-nails benails.de www.benails.de --email you@example.com`.

## Rolling back

**Actions → Deploy → Run workflow** → same salon, action `rollback`. `current` moves to the
previous release instantly. Running it again moves one release further back.

## Adding another salon

1. Add `salons/<slug>/config.ts` and `assets/` (copy `be-nails` and edit).
2. Push — CI builds it together with the other salons.
3. Point the new domain's `A` records (domain and `www`) to the VPS.
4. Run **Deploy** with the new slug. It builds, uploads, creates the vhost and the certificate.

No VPS user, key, secret or variable changes are needed per salon.

## Notes

- Deploys for the same salon are serialized by a concurrency group; different salons can deploy in parallel.
- `scripts/remote-release.sh` runs on the VPS (streamed over SSH, nothing to install there). It validates
  slugs and release IDs and refuses to activate a release without `index.html`.
- Not covered yet: scheduled rebuilds for price/Instagram refreshes (needs the Duri Booking API contract
  and Meta authorization) and a post-deploy HTTP smoke test.
