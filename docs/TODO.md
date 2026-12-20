# TODO

Status of work that is still open. Update this file as items are completed.

## Decisions needed

- [ ] **Which services are public.** Every enabled, non-internal Duri Booking service is shown on the site today, including the "zubuchbar" add-ons. Confirm with the salon owner. To hide an entry, disable it in Duri Booking (the website has no separate filter).
- [ ] **Price freshness.** Prices only update on deploy. Decide how fresh they need to be (see "Scheduled rebuilds" under Integrations).
- [x] **Instagram approach.** Decided: official API (Unified Login token) with re-hosted images, no embeds.

## Waiting on external parties

- [ ] **Domain transfer** of `benails.de` from the previous owner. Blocks the go-live steps below.

## VPS cleanup (do now)

- [ ] **Remove the temporary IP preview vhost** on the VPS (`46.101.133.169`). It was only for checking the first deploy:
  ```bash
  rm /etc/nginx/sites-enabled/be-nails-preview /etc/nginx/sites-available/be-nails-preview
  nginx -t && systemctl reload nginx
  ```
  Afterwards the catch-all server answers unknown hosts with `444`, so the site is no longer reachable by IP.

## Go live with the domain (after the transfer)

Do not start this before the "Before launch" items below are done.

- [ ] Install the provisioner on the VPS: copy `scripts/vps-bootstrap.sh` and `scripts/vps-provision-site.sh`, run the bootstrap again (see docs/DEPLOYMENT.md, step 7).
- [ ] Add the variable `CERTBOT_EMAIL` in GitHub.
- [ ] Point the `A` records of `benails.de` and `www.benails.de` to `46.101.133.169` (remove old `AAAA` records) and wait for DNS to update.
- [ ] Run the **Deploy** workflow: it creates the vhost and the HTTPS certificate automatically.
- [ ] Verify `curl -I https://benails.de`, the redirect from `www`, `/sitemap.xml` and `/robots.txt`.
- [ ] Confirm certificate renewal works: `certbot renew --dry-run`.

## Before launch (placeholder content)

- [ ] Real **Impressum** and **Datenschutz** content from verified business data (legal owner details required; have it reviewed).
- [ ] Replace the AI-generated images `hero.webp` and `booking.webp` in `salons/be-nails/assets/` with real salon photos, and update `assets.heroAlt`.
- [x] Phone number, email address and opening hours come from Duri Booking (no config values needed).
- [ ] Facebook, Instagram and TikTok profile URLs in `social`.
- [ ] Verify the Duri Booking URL and final marketing copy.
- [x] Favicon (`assets.favicon`, generated from the "BE" lettering of the logo; the logo itself is the automatic fallback).

## Integrations (in progress)

- [x] **Price list from Duri Booking** (build-time, `src/integrations/duri-booking.ts`): `GET /studio/<slug>` for the studio id, then `POST /services/get-by-studio`. Disabled and internal services are filtered out on our side. Deploys run with `DATA_STRICT=1`, so an API failure or an empty result fails the build and the current release stays online.
  - [ ] Review with the salon owner that the shown prices/services are what they want public (every enabled, non-internal service is shown, including the "zubuchbar" add-ons).
  - [ ] Optional: per-employee price ranges (`ab`/`von–bis`). The public endpoint only exposes one price per service; ranges would need employee-level data from the backend (the `/v2/services/studio/:studioId` endpoint also returns employee details, so it is not used).
  - [ ] Optional: service extras (`serviceExtras`) are not displayed yet.
- [x] **Opening hours, phone and email from Duri Booking** (same `GET /studio/<slug>` call as the price list, fetched once per build): shown exactly as published (including the backend's 10:00–18:00 defaults) in the contact section, footer and Impressum, and published as schema.org `openingHoursSpecification`, `telephone` and `email`. Config values (`openingHours`, `contact.phone`, `contact.email`) override them.
  - [ ] Optional: street/city also come from the studio response; they could replace the hand-maintained `contact` address.
- [x] **Instagram gallery** (build-time, `src/integrations/instagram.ts`): Business Discovery with one shared token of our own professional account; salon profile from `social.instagram`; latest 6 posts, images re-hosted as WebP at `/instagram/<id>.webp`. Business Discovery was verified manually (profile data and `media_url` returned for another public account). Unit-tested; not yet run end to end through the Astro build with a token.
  - [ ] **Run it locally**: put `INSTAGRAM_ACCESS_TOKEN=<token>` in `.env`, set `social.instagram` in `salons/be-nails/config.ts` (any public Business/Creator profile works for a test), then `npm run dev`.
  - [ ] Add the token to GitHub: secret `INSTAGRAM_ACCESS_TOKEN` (environment `production`); optional variable `INSTAGRAM_ACCOUNT_ID`.
  - [ ] **Token facts.** The token comes from the Unified Login flow (login URL + code exchange), not the dashboard "Generate token" button (those tokens do not carry `instagram_manage_insights`). The configuration showed no expiry, but it can stop working if the app/permissions change or the account is restricted. Keep a note of how it was created (configuration with `instagram_basic` + `instagram_manage_insights`, redirect `https://localhost/`) so it can be recreated.
  - [ ] Rotate the token before production use (it appeared in a chat session) and store it only in GitHub Secrets / local `.env`.
  - [ ] Use a dedicated Instagram account for the token (not a personal one): all salons depend on it. Enable 2FA on the Facebook account that owns the Meta app and add a backup admin. The original Facebook account has a permanent advertising restriction, so a separate clean account owns the app and portfolio.
  - [ ] Verify the Instagram Platform terms on storing/self-hosting images and on showing a third party's public content via Business Discovery (images are re-hosted because Instagram CDN URLs expire; each deploy only contains the 6 current images). Get the salon owner's consent to display their feed.
  - Fallbacks if Business Discovery stops working: a per-salon OAuth token (owner logs in on Meta's page, we exchange the code) or a plain profile link.
  - Embeds (oEmbed / `embed.js`) were rejected: no automatic latest posts, needs consent handling in Germany, and Meta's oEmbed terms prohibit reusing the content.
- [ ] Scheduled rebuilds so prices and Instagram content refresh without a manual deploy (prices only change on deploy today).

## Reusability and operations

- [x] Be Nails-specific text moved out of shared components into `config.content` (`eyebrow`, `bookingHeadline`).
- [x] Verified with a temporary second salon (other theme, domain, no assets, features off): independent build into `dist/<slug>`, no Be Nails text or assets in its output, navigation links for disabled sections dropped. This found and fixed a leak of other salons' assets into every build.
- [ ] Optional: keep a permanent second salon fixture (for example `salons/_example`, excluded from deploys) so CI builds always exercise the reusable path.
- [ ] Test the **rollback** workflow once at least two releases exist.
- [ ] Add a post-deploy HTTP smoke test to the deploy workflow.
- [ ] Optional: `npm run salon:new` script that scaffolds `salons/<slug>/`.
- [ ] Optional: a Footer logo variant (the current logo is dark and would need a light version).
