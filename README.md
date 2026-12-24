# Duri Salon Websites

Reusable Astro static website foundation for salons using Duri Booking.

## Requirements

- Node.js 24+
- npm 11+

## Development

```powershell
$env:SALON="be-nails"
npm run dev
```

Or use the reusable CLI:

```powershell
npm run dev -- --salon=be-nails
npm run build -- --salon=be-nails
npm run preview
```

Build output is written to `dist/<slug>/`, so each salon builds into its own folder and can be deployed independently.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the GitHub Actions → VPS deployment setup, and [docs/TODO.md](docs/TODO.md) for open work.

## Configuration

Add a typed salon configuration at `salons/<slug>/config.ts`. Shared components read only the validated `SalonConfig` model. Never put credentials in salon configuration or committed files.

The Be Nails placeholder data is intentionally conservative:

- No invented phone number, email, opening hours or legal owner.
- Prices come from the Duri Booking public API at build time (see below). No prices are stored in this repo.
- The Instagram gallery appears once `social.instagram` and the shared token are set (see below).

## Adding a salon

1. Copy `salons/be-nails/` to `salons/<slug>/` (the `slug` in `config.ts` must equal the folder name) and edit `config.ts`: name, domain, theme colors, address, `duriBooking.placeSlug`/`bookingUrl`, `social` links (`instagram`, `facebook`, `tiktok`, `x`; full `https://` links, the build fails otherwise; each one is shown as an icon button in the hero, contact section and footer, and `social.instagram` also feeds the gallery), `socialColors` (optional: `"brand"` for official network colors (default), `"monochrome"` for black/white outline buttons, or an object such as `{ instagram: "linear-gradient(...)", facebook: "#1877F2" }` to override individual networks), `content` (headline, description, optional `eyebrow` label and `bookingHeadline`), `features` and `legal`.
2. Replace the files in `salons/<slug>/assets/` (`logo`, `hero`, `booking`; all optional) and reference them in `assets`. Never reuse another salon's images.
3. Check with `npm run dev -- --salon=<slug>`, `npm run check` and `npm test`, then push (CI builds every salon).
4. Deploy with the **Deploy** workflow (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). Point the domain's DNS `A` records at the VPS first; the workflow creates the Nginx virtual host and the HTTPS certificate itself.

Each build only contains the selected salon: `astro.config.mjs` aliases `@salon` to `salons/<slug>`, so other customers' config and assets are never bundled. Sections that a salon turns off in `features` also drop their navigation links.

## Integration status

**Opening hours, phone and email (live).** The studio response also carries the weekly opening and closing times, phone number and email, so the same `GET <api>/studio/<placeSlug>` call (made once per build, shared with the price list) feeds the contact section, footer, Impressum and the schema.org data. Everything is shown exactly as Duri Booking publishes it, including its 10:00–18:00 defaults. Consecutive days with equal hours are grouped, and a day that closes at or before it opens (stored as `00:00:00–00:00:00`) is shown as "Geschlossen". Malformed values are left out instead of guessed. `openingHours`, `contact.phone` and `contact.email` in the salon config take precedence over the API values. API failures follow the same rules as prices (`DATA_STRICT=1` fails the build). Turn the hours off per salon with `features.openingHours: false`.

**Favicon.** `src/integrations/favicon.ts` generates `/favicon.ico` (32 px) and `/apple-touch-icon.png` (180 px) at build time. If the salon sets `assets.favicon` (a square image) it is used as it is; otherwise the logo is turned into a white silhouette on the brand color. A wide wordmark is hard to read at tab size, so for such logos provide a square `assets.favicon` (Be Nails uses the "BE" lettering from its logo). Without a favicon or logo no icon is emitted.

**Price list (live).** `src/integrations/duri-booking.ts` calls `GET <api>/studio/<placeSlug>` to resolve the studio id, then `POST <api>/services/get-by-studio`. The result is validated, disabled/internal services are filtered out, and it is rendered into static HTML.

- The API is called **at build time only** (once per build, with a 10 s timeout and one retry), never by site visitors. Prices are therefore as fresh as the last deploy.
- Without `DATA_STRICT=1` (local dev, CI) an API failure renders a fallback message. With `DATA_STRICT=1` (the deploy workflow) an API failure, an invalid response or an empty list **fails the build**, so the previous release stays online.
- `DURI_BOOKING_API_BASE_URL` overrides the API host (default `https://api.duri-booking.com`); a salon can also set `duriBooking.apiBaseUrl`.

**Instagram gallery (live).** `src/integrations/instagram.ts` reads a salon's latest public posts with Instagram **Business Discovery**: one access token of our own professional Instagram account (Unified Login, `graph.facebook.com`, permissions `instagram_basic` and `instagram_manage_insights`) queries any public Business/Creator account by username. The salon does not have to authorize anything; its profile is taken from `social.instagram` in its config. Images are downloaded at build time, converted to WebP and served from the salon's own domain at `/instagram/<id>.webp`. The page shows 6 posts, each linking to the original post.

- The token is read from `INSTAGRAM_ACCESS_TOKEN`: put it in a local `.env` (git-ignored) for development, and in the `INSTAGRAM_ACCESS_TOKEN` GitHub secret for deployments. It is sent in an `Authorization` header and never logged or written into the site. Optional `INSTAGRAM_ACCOUNT_ID` (variable) pins the token owner's account if the token covers several.
- No token, or no `social.instagram` link: the gallery shows a placeholder (not an error, also not with `DATA_STRICT=1`). With both set, API/image failures follow the same rules as prices (`DATA_STRICT=1` fails the build).
- Limits: the salon's account must be a public Business/Creator account (not age-gated); stories are not available; `media_url` is omitted for some reels/videos (those items are skipped).
- All salons depend on the one token. If its account or app is restricted, galleries stop updating (sites stay up, and strict deploys fail with a clear message).

## Validation

```powershell
npm run validate
npm run check
npm test
npm run build -- --salon=be-nails
```
