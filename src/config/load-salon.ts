import type { SalonConfig } from "../types/salon-config";

export function getSelectedSalonSlug(): string {
  return process.env.SALON?.trim() || "be-nails";
}

export async function loadSalon(slug = getSelectedSalonSlug()): Promise<SalonConfig> {
  const modules = import.meta.glob("/salons/*/config.ts", { eager: true });
  const match = modules[`/salons/${slug}/config.ts`] as
    | { default: SalonConfig }
    | undefined;

  if (!match) {
    throw new Error(`Unknown salon "${slug}". Check the salons/<slug>/config.ts entry.`);
  }

  const config = match.default;
  validateSalonConfig(config);
  return config;
}

function validateSalonConfig(config: SalonConfig): void {
  if (!config.slug || !config.name || !config.domain) {
    throw new Error("Salon configuration requires slug, name, and domain.");
  }
  if (!config.duriBooking?.bookingUrl) {
    throw new Error(`Salon "${config.slug}" has no Duri Booking URL.`);
  }
  if (!/^https?:\/\//.test(config.duriBooking.bookingUrl)) {
    throw new Error(`Salon "${config.slug}" has an invalid booking URL.`);
  }
}
