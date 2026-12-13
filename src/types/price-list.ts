export interface PriceService {
  name: string;
  priceFrom?: number;
  priceTo?: number;
  priceLabel?: "fixed" | "starting" | "range" | "request";
}

export interface PriceCategory {
  name: string;
  services: PriceService[];
}

export interface PriceListData {
  currency: "EUR";
  categories: PriceCategory[];
}
