import type { OpeningDay, OpeningHoursEntry, Weekday } from "../types/opening-hours";
import type { PriceCategory, PriceListData, PriceService } from "../types/price-list";
import type { SalonConfig } from "../types/salon-config";

export const DEFAULT_API_BASE_URL = "https://api.duri-booking.com";

const REQUEST_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1_000;
const ATTEMPTS = 2;

export class DuriBookingError extends Error {}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sortOrderOf = (value: JsonObject): number =>
  typeof value.sortOrder === "number" ? value.sortOrder : 0;

const bySortOrder = (a: JsonObject, b: JsonObject): number => sortOrderOf(a) - sortOrderOf(b);

const asList = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : []);

const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

// MariaDB returns booleans as 0/1.
const isTrue = (value: unknown): boolean => value === true || value === 1;

/* ------------------------------------------------------------------ price list */

function mapService(raw: JsonObject): PriceService | undefined {
  // POST /services/get-by-studio does not filter these itself.
  if (!isTrue(raw.enabled) || isTrue(raw.internal)) return undefined;

  const name = asText(raw.name);
  if (!name) return undefined;

  const service: PriceService = { name };
  const price = raw.price;
  if (typeof price === "number" && Number.isFinite(price) && price > 0) {
    service.priceFrom = price;
    service.priceLabel = "fixed";
  } else {
    service.priceLabel = "request";
  }

  const duration = raw.durationInMinutes;
  if (typeof duration === "number" && Number.isInteger(duration) && duration > 0) {
    service.durationMinutes = duration;
  }
  return service;
}

/** Converts the Duri Booking response into the website's price list. Throws on an unexpected shape. */
export function mapPriceList(payload: unknown): PriceListData {
  // An inactive subscription yields `{ results: {} }`; treat anything but a list as invalid.
  if (!isObject(payload) || !Array.isArray(payload.results)) {
    throw new DuriBookingError("Unexpected price list response: `results` is not a list");
  }

  const categories: PriceCategory[] = [];
  for (const catalog of asList(payload.results).sort(bySortOrder)) {
    const section = asText(catalog.name);
    for (const group of asList(catalog.serviceGroups).sort(bySortOrder)) {
      const services = asList(group.services)
        .sort(bySortOrder)
        .map(mapService)
        .filter((service): service is PriceService => service !== undefined);
      if (services.length === 0) continue;

      const category: PriceCategory = { name: asText(group.name) || section, services };
      if (section) category.section = section;
      categories.push(category);
    }
  }
  return { currency: "EUR", categories };
}

/* ---------------------------------------------------------------- opening hours */

const WEEKDAYS: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const GERMAN_DAY: Record<Weekday, string> = {
  monday: "Montag",
  tuesday: "Dienstag",
  wednesday: "Mittwoch",
  thursday: "Donnerstag",
  friday: "Freitag",
  saturday: "Samstag",
  sunday: "Sonntag",
};

/** "10:00:00" or "9:30" becomes "10:00" / "09:30". */
function parseTime(value: unknown): string | undefined {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(asText(value));
  return match ? `${match[1]?.padStart(2, "0")}:${match[2]}` : undefined;
}

/**
 * Reads the weekly opening hours of the studio response exactly as published. A day is closed when it
 * ends at or before it starts (Duri Booking stores closed days as 00:00:00–00:00:00). Returns undefined
 * only when a value is malformed, so a changed response never turns into guessed hours.
 */
export function mapOpeningHours(studio: unknown): OpeningDay[] | undefined {
  if (!isObject(studio)) return undefined;

  const days: OpeningDay[] = [];
  for (const day of WEEKDAYS) {
    const open = parseTime(studio[`${day}OpeningTime`]);
    const close = parseTime(studio[`${day}ClosingTime`]);
    if (!open || !close) return undefined;
    days.push(close > open ? { day, open, close } : { day });
  }
  return days;
}

/** Groups consecutive days with identical hours: "Montag–Freitag" / "10:00–19:00 Uhr". */
export function formatOpeningHours(days: OpeningDay[]): OpeningHoursEntry[] {
  const groups: { first: Weekday; last: Weekday; day: OpeningDay }[] = [];
  for (const day of days) {
    const previous = groups[groups.length - 1];
    if (previous && previous.day.open === day.open && previous.day.close === day.close) {
      previous.last = day.day;
    } else {
      groups.push({ first: day.day, last: day.day, day });
    }
  }
  return groups.map(({ first, last, day }) => ({
    label: first === last ? GERMAN_DAY[first] : `${GERMAN_DAY[first]}–${GERMAN_DAY[last]}`,
    text: day.open && day.close ? `${day.open}–${day.close} Uhr` : "Geschlossen",
  }));
}

/* ----------------------------------------------------------------- studio + API */

const SCHEMA_DAY: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

/** schema.org OpeningHoursSpecification entries; closed days are left out. */
export function openingHoursSpecification(days: OpeningDay[]) {
  const groups = new Map<string, { dayOfWeek: string[]; opens: string; closes: string }>();
  for (const { day, open, close } of days) {
    if (!open || !close) continue;
    const key = `${open}-${close}`;
    const group = groups.get(key) ?? { dayOfWeek: [], opens: open, closes: close };
    group.dayOfWeek.push(SCHEMA_DAY[day]);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ "@type": "OpeningHoursSpecification", ...group }));
}

export interface StudioInfo {
  id: string;
  openingHours?: OpeningDay[];
  phone?: string;
  email?: string;
}

/** The public contact details of the studio, as shown on the site. */
export interface StudioProfile {
  openingHours?: OpeningDay[];
  phone?: string;
  email?: string;
}

/** Phone numbers are shown as entered; `tel:` links keep only digits and a leading +. */
export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/(?!^\+)[^\d]/g, "")}`;
}

function parsePhone(value: unknown): string | undefined {
  const phone = asText(value);
  return phone.replace(/\D/g, "").length >= 5 && /^[+\d][\d\s()/.+-]*$/.test(phone) ? phone : undefined;
}

function parseEmail(value: unknown): string | undefined {
  const email = asText(value);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : undefined;
}

async function requestJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers: { accept: "application/json", ...init?.headers },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new DuriBookingError(`${init?.method ?? "GET"} ${url} failed with HTTP ${response.status}`);
  }
  return response.json();
}

/** GET /studio/<slug>. Only the id, opening hours, phone and email are read; the response contains more. */
export async function fetchStudio(placeSlug: string, apiBaseUrl: string): Promise<StudioInfo> {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const studio = await requestJson(`${base}/studio/${encodeURIComponent(placeSlug)}`);
  const id = isObject(studio) ? asText(studio.id) : "";
  if (!id) throw new DuriBookingError(`Studio "${placeSlug}" returned no id`);

  const info: StudioInfo = { id };
  const openingHours = mapOpeningHours(studio);
  if (openingHours) info.openingHours = openingHours;
  const phone = parsePhone(isObject(studio) ? studio.phone : undefined);
  if (phone) info.phone = phone;
  const email = parseEmail(isObject(studio) ? studio.email : undefined);
  if (email) info.email = email;
  return info;
}

export async function fetchPriceList(studioId: string, apiBaseUrl: string): Promise<PriceListData> {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const payload = await requestJson(`${base}/services/get-by-studio`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studioId }),
  });
  return mapPriceList(payload);
}

async function withRetry<T>(task: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
  throw lastError;
}

const apiBaseUrlOf = (config: SalonConfig): string =>
  process.env.DURI_BOOKING_API_BASE_URL?.trim() || config.duriBooking.apiBaseUrl || DEFAULT_API_BASE_URL;

const isStrict = (): boolean => process.env.DATA_STRICT === "1";

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const studios = new Map<string, Promise<StudioInfo>>();

/** The studio is fetched once per build and shared by the price list and the opening hours. */
function getStudio(config: SalonConfig): Promise<StudioInfo> {
  let result = studios.get(config.slug);
  if (!result) {
    result = withRetry(() => fetchStudio(config.duriBooking.placeSlug, apiBaseUrlOf(config)));
    studios.set(config.slug, result);
  }
  return result;
}

async function loadPriceList(config: SalonConfig): Promise<PriceListData> {
  try {
    const studio = await getStudio(config);
    const data = await withRetry(() => fetchPriceList(studio.id, apiBaseUrlOf(config)));
    if (data.categories.length === 0) {
      throw new DuriBookingError("The API returned no public services");
    }
    return data;
  } catch (error) {
    // DATA_STRICT=1 (deploy workflow): fail the build so the previous release stays online.
    if (isStrict()) throw error;
    console.warn(`[price-list] ${config.slug}: ${messageOf(error)}. Rendering the fallback message.`);
    return { currency: "EUR", categories: [] };
  }
}

const priceLists = new Map<string, Promise<PriceListData>>();

/** Fetched once per build and shared by every page. */
export function getPriceList(config: SalonConfig): Promise<PriceListData> {
  let result = priceLists.get(config.slug);
  if (!result) {
    result = loadPriceList(config);
    priceLists.set(config.slug, result);
  }
  return result;
}

/** Contact details: values written in the salon config win over those from Duri Booking. */
export function contactOf(config: SalonConfig, profile: StudioProfile): { phone?: string; email?: string } {
  const phone = config.contact.phone ?? profile.phone;
  const email = config.contact.email ?? profile.email;
  return { ...(phone && { phone }), ...(email && { email }) };
}

/**
 * Opening hours, phone and email from Duri Booking. Missing or malformed values are left out. An API
 * failure follows the same rules as prices (DATA_STRICT=1 fails the build).
 */
export async function getStudioProfile(config: SalonConfig): Promise<StudioProfile> {
  try {
    const { id: _id, ...profile } = await getStudio(config);
    return profile;
  } catch (error) {
    if (isStrict()) throw error;
    console.warn(`[studio] ${config.slug}: ${messageOf(error)}. Showing the fallback.`);
    return {};
  }
}
