export interface PriceService {
  name: string;
  priceFrom?: number;
  priceTo?: number;
  priceLabel?: "fixed" | "starting" | "range" | "request";
  durationMinutes?: number;
}

export interface PriceCategory {
  name: string;
  /** Optional heading above a set of categories (a service catalog in Duri Booking). */
  section?: string;
  services: PriceService[];
}

export interface PriceListData {
  currency: "EUR";
  categories: PriceCategory[];
}
