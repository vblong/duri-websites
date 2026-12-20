import type { SalonConfig } from "../types/salon-config";
// "@salon" is a build-time alias for salons/<selected slug> (see astro.config.mjs): only that
// salon's config is bundled. Types are checked against the Be Nails folder (tsconfig paths).
import selected from "@salon/config";

export function getSelectedSalonSlug(): string {
  return process.env.SALON?.trim() || "be-nails";
}

export async function loadSalon(): Promise<SalonConfig> {
  const config: SalonConfig = selected;
  validateSalonConfig(config);
  const expected = getSelectedSalonSlug();
  if (config.slug !== expected) {
    throw new Error(`salons/${expected}/config.ts declares slug "${config.slug}"; it must match the folder name.`);
  }
  return config;
}

function validateSalonConfig(config: SalonConfig): void {
  if (!config.slug || !config.name || !config.domain) {
    throw new Error("Salon configuration requires slug, name, and domain.");
  }
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(config.domain)) {
    throw new Error(`Salon "${config.slug}": domain must be a bare lowercase host name such as "benails.de".`);
  }
  if (!config.duriBooking?.bookingUrl) {
    throw new Error(`Salon "${config.slug}" has no Duri Booking URL.`);
  }
  if (!/^https?:\/\//.test(config.duriBooking.bookingUrl)) {
    throw new Error(`Salon "${config.slug}" has an invalid booking URL.`);
  }
  for (const [network, url] of Object.entries(config.social)) {
    if (url && !/^https:\/\//.test(url)) {
      throw new Error(`Salon "${config.slug}": social.${network} must be a full https:// link.`);
    }
  }
}
