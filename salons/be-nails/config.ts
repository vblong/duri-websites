import type { SalonConfig } from "../../src/types/salon-config";

export default {
  slug: "be-nails",
  name: "Be Nails",
  domain: "benails.de",
  locale: "de-DE",
  theme: {
    primary: "#006C6D",
    secondary: "#D9EEEE",
    background: "#FFFFFF",
    surface: "#F5F5F5",
    text: "#171717",
    muted: "#737373",
  },
  contact: {
    street: "Herzog-Heinrich-Straße 37",
    postalCode: "80336",
    city: "München",
    country: "Deutschland",
  },
  social: {
    instagram: "https://www.instagram.com/benails_munich",
    facebook: "https://www.facebook.com/benailsmunich",
    tiktok: "https://www.tiktok.com/@benailsmunich",
  },
  // "brand" = official network colors, "monochrome" = black/white, or per-network overrides.
  socialColors: "brand",
  // AI-generated development placeholder. Replace with a real salon photo before launch.
  assets: {
    logo: "logo.png",
    hero: "hero.webp",
    heroAlt: "Gepflegte Hand mit petrolfarben und weiß lackierten Nägeln",
    booking: "booking.webp",
    favicon: "favicon.png",
  },
  duriBooking: {
    placeSlug: "be-nails",
    bookingUrl: "https://duri-booking.com/place/be-nails/booking",
  },
  content: {
    headline: "Schöne Nägel. Dein Moment.",
    description: "Dein Nagelstudio im Herzen von München.",
    eyebrow: "Nagelstudio München",
    bookingHeadline: "Bereit für schöne Nägel?",
  },
  seo: {
    title: "Be Nails | Nagelstudio in München",
    description: "Modern gepflegte Nägel im Herzen von München.",
  },
  openingHours: [],
  features: {
    priceList: true,
    instagramGallery: true,
    openingHours: true,
  },
  legal: {
    ownerPlaceholder:
      "Angaben zum Betreiber werden vor Veröffentlichung ergänzt.",
  },
} satisfies SalonConfig;
