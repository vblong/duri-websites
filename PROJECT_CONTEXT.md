# Duri Websites — Project Context & Implementation Instructions

## 1. Project Overview

Duri Websites is a reusable website solution for beauty salons, nail studios, hair salons, and other businesses using Duri Booking.

The immediate objective is to build and deliver a production-ready website for the first customer, Be Nails, while establishing a reusable foundation for future customers. The project is intended to become an additional commercial service within the Duri Booking ecosystem.

### Business objectives

- Deliver the first website quickly, ideally by December 14–15, 2026.
- Reuse the same codebase for multiple independent customer websites.
- Minimize technical effort required to onboard future customers.
- Avoid duplicating business data already maintained in Duri Booking.
- Allow salon owners to update prices through Duri Booking and publish new gallery content through Instagram.
- Keep infrastructure costs and maintenance requirements low.
- Target approximately 30–90 minutes of technical onboarding effort for future salons using the same template, assuming assets and integrations are ready.

### Engineering philosophy

**Delivery First, Reusability Second.**

Build a maintainable and configurable solution, but avoid premature abstractions and unnecessary infrastructure. Do not build a CMS, administration dashboard, visual website builder, or separate backend for each salon at this stage.

## 2. First Customer — Be Nails

| Property | Value |
|---|---|
| Business name | Be Nails |
| Business type | Nail Studio |
| Salon slug | be-nails |
| Domain | benails.de |
| Address | Herzog-Heinrich-Straße 37, 80336 München-Ludwigsvorstadt-Isarvorstadt |
| Website language | German |
| Locale | de-DE |
| Currency | EUR |
| Booking URL | https://duri-booking.com/place/be-nails/booking |
| Design direction | Modern Monochrome (Option B) with Sky Blue accents |

### Customer requirements

The salon owner explicitly requested:

- Links to Instagram, Facebook, and TikTok.
- Automatically displaying content from the salon's Instagram account.
- Displaying the salon's price list.
- Online booking buttons linking to Duri Booking.

The following information is not yet available:

- Official logo, salon photographs, nail design photographs.
- Instagram, Facebook, and TikTok profile URLs.
- Instagram account type and API authorization.
- Telephone number, email address, opening hours.
- Legal business owner information.
- Existing domain registrar and DNS configuration.
- Reference websites.

Use clearly identifiable placeholders during development where necessary. Never invent customer contact details, prices, reviews, opening hours, social media accounts, or legal information.

## 3. Technology Stack

- Astro — static site generation.
- TypeScript with strict typing.
- Tailwind CSS via the Vite integration.
- CSS custom properties for customer-specific theming.
- Nginx for static website hosting.
- Linux VPS shared by multiple customer websites, separate from existing Duri Booking infrastructure.
- Let's Encrypt / Certbot for HTTPS.
- GitHub Actions for future deployment automation.
- Duri Booking API for business data.
- Official Instagram API for Instagram content integration.

### Technical constraints

- Prefer static HTML generation and Astro components.
- No SSR unless a concrete requirement makes it necessary.
- No persistent Node.js runtime required for serving the generated websites.
- No separate database, customer authentication, or independent booking engine.
- No Kubernetes or Docker unless justified by an actual deployment requirement.
- Minimize client-side JavaScript.

## 4. Current Development Environment

Project directory: `C:\Projects\duri-websites`

- Windows.
- Node.js v24.15.0.
- npm v11.12.1.
- Astro project initialization has been started.

The following installation command previously failed:

```bash
npm install tailwindcss @tailwindcss/vite
```

Error:

```text
npm error code ETARGET
npm error notarget No matching version found for astro@^7.5.1
with a date before 12/6/2026
```

The confirmed cause was an npm user configuration:

```ini
before = "2026-12-06T10:48:30.784Z"
```

Located in the user's `.npmrc`. `npm config get min-release-age` returned `null`.

A proposed resolution was:

```bash
npm config delete before --location=user
npm config set min-release-age 7 --location=user
npm install astro@latest --save-exact
npm install tailwindcss @tailwindcss/vite
```

The successful execution of these commands has not yet been confirmed. These are proposed commands, not instructions to silently change user-wide settings.

Before making further changes:

1. Inspect the existing repository.
2. Inspect `package.json` and the lockfile.
3. Check installed dependencies.
4. Verify the current npm configuration.
5. Verify compatible Astro and Tailwind versions and npm support for the proposed policy.
6. Resolve dependency problems without unnecessarily disabling supply chain security.
7. Do not silently modify global npm settings.

Prefer maintaining a seven-day minimum release age where supported. Do not recreate the project or overwrite existing work unnecessarily.

## 5. Multi-Customer Architecture

Use a single shared codebase with independent customer configurations and independent static builds.

Each customer website should have its own configuration, branding, assets, domain, legal content, integration configuration, build artifacts, and deployment directory.

Shared across customers: components, layouts, design system, integration clients, build scripts, deployment scripts, SEO utilities, and validation logic.

Do not hardcode Be Nails-specific information inside shared components.

### Proposed directory structure

```text
duri-websites/
├── salons/
│   ├── be-nails/
│   │   ├── config.ts
│   │   ├── assets/
│   │   └── legal/
│   │       ├── impressum.md
│   │       └── datenschutz.md
│   └── future-salon/
├── src/
│   ├── components/
│   │   ├── Header.astro
│   │   ├── Hero.astro
│   │   ├── SocialLinks.astro
│   │   ├── PriceList.astro
│   │   ├── InstagramGallery.astro
│   │   ├── BookingCTA.astro
│   │   ├── OpeningHours.astro
│   │   ├── Contact.astro
│   │   └── Footer.astro
│   ├── layouts/
│   │   └── BaseLayout.astro
│   ├── pages/
│   │   ├── index.astro
│   │   ├── impressum.astro
│   │   └── datenschutz.astro
│   ├── integrations/
│   │   ├── duri-booking.ts
│   │   └── instagram.ts
│   ├── config/
│   │   └── load-salon.ts
│   ├── types/
│   │   └── salon-config.ts
│   └── styles/
│       └── global.css
├── scripts/
│   ├── build.ts
│   ├── deploy.ts
│   └── sync.ts
├── public/
├── astro.config.mjs
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

This structure is a proposal, not a mandatory implementation detail. Adjust it if Astro's conventions or simpler alternatives provide a better solution.

### Salon selection

Support selecting a salon through an environment variable or a cross-platform CLI.

Example on PowerShell:

```powershell
$env:SALON = "be-nails"
npm run dev
```

Desired future CLI:

```bash
npm run build -- --salon=be-nails
npm run build -- --salon=another-salon
```

Implement the CLI if useful. These commands do not currently exist. Ensure builds do not accidentally include other customers' private configuration, credentials, legal information, or assets.

## 6. Customer Configuration

Use a strongly typed configuration model.

Suggested starting interface (`src/types/salon-config.ts`):

```typescript
export interface SalonConfig {
    slug: string;
    name: string;
    domain: string;
    locale: string;

    theme: {
        primary: string;
        secondary: string;
        background: string;
        surface: string;
        text: string;
        muted: string;
    };

    contact: {
        street: string;
        postalCode: string;
        city: string;
        phone?: string;
        email?: string;
    };

    social: {
        instagram?: string;
        facebook?: string;
        tiktok?: string;
        x?: string;
    };
    socialColors?: "brand" | "monochrome" | Partial<Record<"instagram" | "facebook" | "tiktok" | "x", string>>;

    duriBooking: {
        placeSlug: string;
        bookingUrl: string;
    };

    content: {
        headline: string;
        description: string;
    };

    features: {
        priceList: boolean;
        instagramGallery: boolean;
        openingHours: boolean;
    };
}
```

Extend this model when required to support SEO metadata, logo and hero assets, configurable navigation, section visibility, optional content sections, safe public integration settings, and legal content references. Keep sensitive credentials outside this configuration.

### Initial Be Nails configuration (`salons/be-nails/config.ts`)

```typescript
import type { SalonConfig } from "../../src/types/salon-config";

export default {
    slug: "be-nails",
    name: "Be Nails",
    domain: "benails.de",
    locale: "de-DE",

    theme: {
        primary: "#2563EB",
        secondary: "#DBEAFE",
        background: "#FFFFFF",
        surface: "#F5F5F5",
        text: "#171717",
        muted: "#737373"
    },

    contact: {
        street: "Herzog-Heinrich-Straße 37",
        postalCode: "80336",
        city: "München"
    },

    social: {},

    duriBooking: {
        placeSlug: "be-nails",
        bookingUrl:
            "https://duri-booking.com/place/be-nails/booking"
    },

    content: {
        headline: "Schöne Nägel. Dein Moment.",
        description: "Dein Nagelstudio im Herzen von München."
    },

    features: {
        priceList: true,
        instagramGallery: true,
        openingHours: true
    }
} satisfies SalonConfig;
```

The marketing copy is provisional and may be improved.

## 7. Design Requirements

### Design direction

Modern Monochrome — Sky Blue (Option B). Minimalistic, modern, elegant, professional, clean, and suitable for a beauty business. Avoid a generic SaaS landing page appearance.

### Color palette

| Purpose | Color |
|---|---|
| Background | #FFFFFF |
| Secondary surface | #F5F5F5 |
| Primary text | #171717 |
| Muted text | #737373 |
| Soft blue | #DBEAFE |
| Primary action | #2563EB |

Use sky-blue accents while maintaining sufficient contrast and accessibility. The palette must be configurable through CSS custom properties rather than hardcoded throughout components.

```css
:root {
    --color-primary: #2563EB;
    --color-secondary: #DBEAFE;
    --color-background: #FFFFFF;
    --color-surface: #F5F5F5;
    --color-text: #171717;
    --color-muted: #737373;
}
```

### Layout principles

- Generous whitespace, strong visual hierarchy, clean typography.
- Large, high-quality photographs.
- Responsive, mobile-first layout.
- Minimal visual effects and consistent spacing.
- Clearly visible booking actions and accessible navigation.
- Avoid excessive shadows, gradients, animations, rounded cards, decorative icons, and unnecessary visual clutter.
- Prefer real customer photographs before production release.
- Do not use third-party images without appropriate usage rights.

## 8. Website Pages and Sections

### Routes

| Route | Purpose |
|---|---|
| / | Main website |
| /impressum | Legal notice |
| /datenschutz | Privacy policy |

The booking system remains external and is handled by Duri Booking.

### Header

- Salon logo or text-based brand.
- Navigation and accessible mobile navigation.
- Prominent booking button.
- Suggested navigation: Startseite, Preise, Galerie, Kontakt.

### Hero

- Salon name, German headline, short introductory description, hero photograph.
- Primary booking CTA: `Jetzt Termin buchen`.
- Social media links.

### Price List

- Display categories and services.
- Display fixed prices or price ranges with German currency formatting.
- Obtain real prices from Duri Booking.
- Handle loading, missing data, and unavailable data appropriately.

### Instagram Gallery

- Display recent Instagram posts in a visually consistent image grid, initially six posts.
- Support image posts, carousel covers, and video thumbnails where available.
- Link each item to its original Instagram post.
- Include a link to the Instagram profile.
- Suggested heading: `Inspiration auf Instagram`.

### Booking CTA

Repeat the main booking action at an appropriate location on the page. Every booking button must point to the configured Duri Booking booking URL.

### Contact and Opening Hours

- Address, telephone number and email address if available.
- Opening hours.
- External Google Maps directions link (no mandatory embedded iframe).
- Instagram, Facebook, and TikTok links.

### Footer

Salon name, contact details, social media links, Impressum, Datenschutz, and copyright. Do not display broken links for unavailable social media URLs.

## 9. Duri Booking Integration

Duri Booking is an existing SaaS product developed and operated by the project owner. Its backend uses Node.js, Express, Sequelize, and MariaDB.

The website should reuse business data maintained in Duri Booking rather than creating duplicate data management workflows.

### Integration objectives

- Public price list and service categories.
- Public opening hours, if supported.
- Potentially other public business information in the future.

### Important pricing consideration

Duri Booking supports different service prices and durations depending on the employee. The website must not assume every service has a single fixed price.

Support:

- Fixed price: `25,00 €`
- Price range: `25,00–30,00 €`
- Starting price: `ab 25,00 €`
- Price on request: `Auf Anfrage`, only where appropriate.

### Proposed API contract

The following is illustrative and has not been implemented or verified.

```http
GET /api/public/places/be-nails/price-list
```

Example response:

```json
{
    "currency": "EUR",
    "categories": [
        {
            "name": "Maniküre",
            "services": [
                {
                    "name": "Klassische Maniküre",
                    "priceFrom": 25,
                    "priceTo": 30
                }
            ]
        }
    ]
}
```

The example service names and prices are mock data.

Before implementing the real integration:

- Inspect the existing API contract if access is provided.
- Request actual API documentation or response structure from the project owner.
- Determine whether an existing public endpoint can be reused.
- Do not invent an existing endpoint.
- Do not modify the Duri Booking backend without approval.
- Only return active, publicly bookable services and other authorized public business information.

Never expose customer records, employee private information, booking records, unnecessary internal identifiers, authentication credentials, or business analytics.

### Implementation strategy

1. Define a typed internal price-list model.
2. Create a mock data provider.
3. Implement and test the PriceList component.
4. Implement a Duri Booking API adapter once the actual contract is confirmed.
5. Validate external data.
6. Handle unavailable API responses gracefully.

## 10. Instagram Integration

The salon owner wants Instagram content to appear automatically on the website.

### Preferred approach

Use the official Meta Instagram API, subject to current API availability, permissions, account eligibility, and applicable platform terms. Verify current Meta documentation before implementation: https://developers.facebook.com/docs/instagram/platform/

Determine:

- Whether the salon uses a Professional Instagram account.
- Required application configuration and OAuth authorization.
- Required permissions and app review requirements.
- Token expiration and refresh behavior.
- Media caching and storage restrictions.
- Production authorization requirements for multiple customers.

Do not assume these requirements have already been fulfilled.

### Security requirements

Never expose access tokens in frontend code, commit them to Git, or log sensitive token values. Store credentials in a secure environment configuration and isolate them per customer.

### Avoid

- Scraping Instagram HTML or using unofficial Instagram APIs.
- Fragile browser automation.
- Mandatory third-party tracking scripts.
- Hardcoded post URLs as the final automatic synchronization solution.

### Initial implementation

Build the InstagramGallery component using typed mock media data. The website must remain usable when Instagram integration is disabled or temporarily unavailable. Use an external Instagram profile link as a fallback when a valid profile URL is available.

Do not block the first website release solely because Meta authorization or app review is incomplete, provided the project owner and customer agree to the temporary limitation.

## 11. Data Synchronization Architecture

Prefer build-time or scheduled server-side synchronization while serving static website artifacts.

Proposed flow:

```text
Duri Booking API      Instagram API
        |                   |
        +---------+---------+
                  v
         Data synchronization
                  |
                  v
         Validate and cache data
                  |
                  v
         Astro static build
                  |
                  v
         Atomic deployment
                  |
                  v
         Nginx / HTTPS / Customer domain
```

Suggested refresh intervals:

- Prices: every 15 minutes.
- Opening hours: every hour.
- Instagram gallery: every six hours.
- Static content: when deploying.

These are initial proposals, not strict requirements. Choose a simpler approach if appropriate for the first release.

### Reliability requirements

- Retain the last known valid data where appropriate.
- Do not replace valid data with malformed or incomplete API responses.
- Avoid deploying a broken build.
- Avoid unnecessary rebuilds when data has not changed.
- Make synchronization failures visible to the operator.
- Preserve the previous working website when deployment fails.
- Document behavior when cached prices become outdated.
- Verify that displaying cached Instagram content complies with platform requirements.

Consider whether scheduled rebuilds, webhook-triggered builds, or another lightweight mechanism provides the best trade-off.

## 12. Hosting and Deployment

The intended production architecture is one shared Linux VPS hosting multiple static customer websites.

Example:

```text
/var/www/duri-websites/
├── be-nails/
│   ├── releases/
│   └── current/
└── another-salon/
    ├── releases/
    └── current/
```

Each domain should have an independent Nginx virtual host, independent document root, valid HTTPS certificate, isolated build artifacts, and independent deployment and rollback.

The existing Duri Booking infrastructure remains separate.

### Deployment objectives

- Build locally or through CI.
- Transfer static artifacts to the VPS.
- Validate the new release.
- Switch to the new release atomically.
- Retain previous releases for rollback.
- Avoid downtime during updates.

Do not provision or purchase infrastructure without the project owner's approval. The VPS provider and exact operating system have not yet been selected.

## 13. SEO, Accessibility and Privacy

### SEO

Implement configurable page title, meta description, canonical URLs, Open Graph metadata, sitemap, robots.txt, German-language document metadata, relevant LocalBusiness or NailSalon structured data where supported, semantic HTML, and meaningful image alt text.

Structured data must only contain verified customer information. Do not invent ratings, reviews, opening hours, or business attributes.

### Accessibility

- Keyboard navigation and accessible mobile menu.
- Visible focus indicators and sufficient color contrast.
- Appropriate button and link semantics.
- Responsive text sizes and accessible social media links.
- Reduced-motion support where relevant.

### Performance

- Optimize images and use responsive image sizes.
- Lazy-load non-critical images.
- Minimize third-party scripts and JavaScript.
- Prevent layout shifts.

### Privacy and legal requirements

The website targets Germany. Include Impressum and Datenschutz pages. Actual legal content requires verified business information and review of the real data processing activities.

Do not invent legal owner details or present generated legal text as legally verified. Avoid unnecessary analytics, tracking scripts, external fonts, and embedded third-party services. Assess consent and privacy requirements based on the actual implementation.

## 14. Implementation Phases

### Phase 1 — Repository inspection and environment setup

- Inspect existing files.
- Resolve dependency installation problems.
- Verify Astro and Tailwind integration.
- Confirm development server and production build work.

### Phase 2 — Reusable foundation

- Define salon configuration types and implement salon selection.
- Implement theme variables and shared layout.
- Establish customer asset handling and configuration validation.

### Phase 3 — Website UI

- Implement header, navigation, hero, and social links.
- Implement price list and Instagram gallery using mock data.
- Implement booking CTA, contact, opening hours, and footer.
- Implement legal page layouts.

### Phase 4 — Quality

- Responsive design, SEO, accessibility, image optimization.
- Validate all booking links and conditional section rendering.
- Check empty and missing data states.
- Run production build.

### Phase 5 — Real integrations

- Confirm Duri Booking API contract.
- Implement price-list integration and opening-hours integration if supported.
- Verify Instagram account eligibility and authorization.
- Implement Instagram integration when prerequisites are satisfied.

### Phase 6 — Deployment

- Confirm hosting provider and domain ownership.
- Configure VPS, Nginx, and HTTPS with approval.
- Deploy preview or production release with approval.
- Validate website on desktop and mobile.
- Document rollback procedure.

### Phase 7 — Reusability verification

Create a temporary second salon configuration to verify that branding can be changed without modifying shared components, domains and booking URLs are independent, social links are independent, optional sections can be disabled, customer assets are isolated, and multiple independent builds work correctly.

Do not deploy the test salon publicly.

## 15. Definition of Done

### Initial functional website

- [ ] Astro development server runs successfully.
- [ ] Production build succeeds.
- [ ] Responsive German homepage exists.
- [ ] Modern Monochrome / Sky Blue design is implemented.
- [ ] Booking buttons point to the correct Duri Booking URL.
- [ ] Social media links are configurable.
- [ ] Price list component exists.
- [ ] Instagram gallery component exists.
- [ ] Contact section exists.
- [ ] Impressum and Datenschutz routes exist.
- [ ] Missing data is handled gracefully.
- [ ] Customer-specific information is separated from shared components.

### Production-ready release

In addition to the initial functional website:

- [ ] Customer content has been verified.
- [ ] Images are authorized for use.
- [ ] Prices come from a verified source.
- [ ] Real contact details are correct.
- [ ] Social media URLs are correct.
- [ ] Legal information has been provided and reviewed.
- [ ] Instagram integration works, or an explicitly agreed fallback is documented.
- [ ] HTTPS works.
- [ ] DNS is correctly configured.
- [ ] Production deployment succeeds.
- [ ] Mobile and desktop testing has been completed.
- [ ] Deployment and maintenance instructions are documented.
- [ ] No mock prices or misleading placeholder content remain visible.

## 16. Instructions for the Coding Agent

Act as an experienced software engineer responsible for implementing this project. The project owner is an experienced full-stack software engineer. Avoid unnecessary beginner-level explanations.

Your responsibilities:

1. Inspect the existing repository before making changes.
2. Identify incomplete or conflicting requirements.
3. Implement the project incrementally.
4. Prefer simple and maintainable solutions.
5. Make reasonable reversible technical decisions independently.
6. Use TypeScript type safety.
7. Follow current Astro and Tailwind best practices.
8. Verify current library documentation where necessary.
9. Run builds and relevant tests after meaningful changes.
10. Fix implementation errors rather than merely describing them.
11. Keep the README updated.
12. Clearly distinguish working features from placeholders.
13. Never invent business information or external API contracts.
14. Never expose or commit secrets.
15. Do not modify the existing Duri Booking production system without approval.
16. Do not make purchases, publish websites, or change DNS without approval.
17. Do not claim successful verification unless it has actually been performed.

Do not spend excessive time designing speculative future infrastructure. Prioritize producing a high-quality working website for Be Nails.

### Start now

Begin with repository inspection and dependency verification. Then implement the reusable foundation and complete the initial Be Nails website using clearly identified mock data wherever external integration details are unavailable.

Continue implementing reversible, unblocked work without waiting for unnecessary confirmation. Request input only when a missing decision, credential, API contract, customer resource, or external permission genuinely blocks further progress.

At the end, provide:

- Summary of implemented features.
- Files created or modified.
- Commands to run the project.
- Build and test results.
- Outstanding requirements.
- Known limitations.
- Deployment readiness.
- Instructions for onboarding another salon.

## 17. Agent Launch Prompt

Read `PROJECT_CONTEXT.md` completely and treat it as the primary project requirements and architectural context.

Inspect the existing repository, verify the development environment, and start implementing the project incrementally.

Prioritize delivering a working Be Nails website while keeping the architecture reusable for future salons.

Make reasonable technical decisions independently, run builds and tests, and document your changes. Ask me only when genuinely blocked by missing business information, external API contracts, credentials, or permissions.

Do not just provide code snippets. Implement the changes directly in the repository.
