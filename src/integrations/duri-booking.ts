import type { PriceListData } from "../types/price-list";

export async function getMockPriceList(): Promise<PriceListData> {
  return {
    currency: "EUR",
    categories: [],
  };
}
