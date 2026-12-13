export interface SalonTheme {
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
}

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
  };
  duriBooking: {
    placeSlug: string;
    bookingUrl: string;
  };
  content: {
    headline: string;
    description: string;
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
  };
  openingHours?: {
    label: string;
    text: string;
  }[];
  features: {
    priceList: boolean;
    instagramGallery: boolean;
    openingHours: boolean;
  };
  legal: {
    ownerPlaceholder: string;
  };
}
