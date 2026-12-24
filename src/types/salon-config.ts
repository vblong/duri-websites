import type { OpeningHoursEntry } from "./opening-hours";

export interface SalonTheme {
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
}

export type SocialNetworkKey = "instagram" | "facebook" | "tiktok" | "x";

/**
 * Social button colors:
 * - "brand" (default): official colors of each network.
 * - "monochrome": black/white outline buttons in the surrounding text color.
 * - object: per-network overrides (any CSS color or gradient; the icon stays white).
 */
export type SocialColorsConfig =
  | "brand"
  | "monochrome"
  | Partial<Record<SocialNetworkKey, string>>;

export interface SalonConfig {
  slug: string;
  name: string;
  domain: string;
  locale: string;
  theme: SalonTheme;
  contact: {
    street: string;
    postalCode: string;
    city: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  social: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    x?: string;
  };
  /** Defaults to "brand". Set to "monochrome" for black/white buttons or pass per-network colors. */
  socialColors?: SocialColorsConfig;
  duriBooking: {
    placeSlug: string;
    bookingUrl: string;
    /** Defaults to https://api.duri-booking.com. */
    apiBaseUrl?: string;
  };
  content: {
    headline: string;
    description: string;
    /** Small label above the headline (for example "Nagelstudio München"). Omitted when not set. */
    eyebrow?: string;
    /** Heading of the booking section. Defaults to "Bereit für deinen Termin?". */
    bookingHeadline?: string;
  };
  seo?: {
    title?: string;
    description?: string;
  };
  assets?: {
    logo?: string;
    hero?: string;
    heroAlt?: string;
    booking?: string;
    /** Square icon source for the favicon. Without it the favicon is generated from `logo`. */
    favicon?: string;
  };
  /** Optional manual opening hours. They take precedence over the hours from Duri Booking. */
  openingHours?: OpeningHoursEntry[];
  features: {
    priceList: boolean;
    instagramGallery: boolean;
    openingHours: boolean;
  };
  legal: {
    ownerPlaceholder: string;
  };
}
