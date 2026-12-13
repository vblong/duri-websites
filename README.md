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

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the GitHub Actions → VPS deployment setup.

## Configuration

Add a typed salon configuration at `salons/<slug>/config.ts`. Shared components read only the validated `SalonConfig` model. Never put credentials in salon configuration or committed files.

The Be Nails placeholder data is intentionally conservative:

- No invented phone number, email, opening hours, social profile, legal owner, or real prices.
- Prices in the component are clearly mock data and must be replaced through a verified Duri Booking public API contract.
- Instagram remains in a disabled/fallback state until official Meta authorization is configured.

## Integration status

Price and Instagram providers currently return typed mock data or an empty state. Real integrations must validate public API responses, retain the last known valid cache where appropriate, and must not expose credentials in frontend code.

## Validation

```powershell
npm run validate
npm run check
npm run build -- --salon=be-nails
```
