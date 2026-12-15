import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  contactOf,
  DuriBookingError,
  fetchPriceList,
  fetchStudio,
  formatOpeningHours,
  getPriceList,
  getStudioProfile,
  mapOpeningHours,
  mapPriceList,
  openingHoursSpecification,
  phoneHref,
} from "./duri-booking.ts";
import type { SalonConfig } from "../types/salon-config";

const service = (overrides: Record<string, unknown> = {}) => ({
  name: "Natur",
  price: 40,
  durationInMinutes: 60,
  sortOrder: 0,
  enabled: 1,
  internal: 0,
  ...overrides,
});

describe("mapPriceList", () => {
  it("sorts, filters hidden services, drops empty groups and maps prices", () => {
    const result = mapPriceList({
      results: [
        {
          name: "B catalog",
          sortOrder: 2,
          serviceGroups: [
            { name: "Only hidden", sortOrder: 0, services: [service({ enabled: 0 }), service({ internal: 1 })] },
          ],
        },
        {
          name: "A catalog",
          sortOrder: 1,
          serviceGroups: [
            { name: "Second", sortOrder: 1, services: [service({ name: "Free", price: 0, durationInMinutes: null })] },
            {
              name: "First",
              sortOrder: 0,
              services: [service({ name: "Later", sortOrder: 1, price: 12.5 }), service({ name: "Earlier" })],
            },
          ],
        },
      ],
    });

    assert.deepEqual(result, {
      currency: "EUR",
      categories: [
        {
          name: "First",
          section: "A catalog",
          services: [
            { name: "Earlier", priceFrom: 40, priceLabel: "fixed", durationMinutes: 60 },
            { name: "Later", priceFrom: 12.5, priceLabel: "fixed", durationMinutes: 60 },
          ],
        },
        { name: "Second", section: "A catalog", services: [{ name: "Free", priceLabel: "request" }] },
      ],
    });
  });

  it("rejects responses that are not a results list", () => {
    assert.throws(() => mapPriceList({ results: {} }), DuriBookingError);
    assert.throws(() => mapPriceList(null), DuriBookingError);
  });
});

const studioResponse = (overrides: Record<string, unknown> = {}) => {
  const hours: Record<string, string> = {};
  for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday"]) {
    hours[`${day}OpeningTime`] = "10:00:00";
    hours[`${day}ClosingTime`] = "19:00:00";
  }
  return {
    id: "studio-1",
    phone: "ignored",
    ...hours,
    saturdayOpeningTime: "10:00:00",
    saturdayClosingTime: "17:00:00",
    sundayOpeningTime: "00:00:00",
    sundayClosingTime: "00:00:00",
    ...overrides,
  };
};

describe("opening hours", () => {
  it("groups consecutive days and marks closed days", () => {
    const days = mapOpeningHours(studioResponse());
    assert.ok(days);
    assert.deepEqual(formatOpeningHours(days), [
      { label: "Montag–Freitag", text: "10:00–19:00 Uhr" },
      { label: "Samstag", text: "10:00–17:00 Uhr" },
      { label: "Sonntag", text: "Geschlossen" },
    ]);
  });

  it("describes open days for schema.org and skips closed ones", () => {
    const days = mapOpeningHours(studioResponse({ wednesdayOpeningTime: "9:30:00" }));
    assert.ok(days);
    assert.deepEqual(openingHoursSpecification(days), [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Thursday", "Friday"], opens: "10:00", closes: "19:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Wednesday"], opens: "09:30", closes: "19:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday"], opens: "10:00", closes: "17:00" },
    ]);
  });

  it("returns nothing for malformed values", () => {
    assert.equal(mapOpeningHours(studioResponse({ mondayOpeningTime: "soon" })), undefined);
    assert.equal(mapOpeningHours(studioResponse({ fridayClosingTime: null })), undefined);
    assert.equal(mapOpeningHours(null), undefined);
  });

  it("shows exactly what the studio publishes, including the 10:00–18:00 defaults and a closed week", () => {
    const defaults: Record<string, string> = {};
    const closed: Record<string, string> = {};
    for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]) {
      defaults[`${day}OpeningTime`] = "10:00:00";
      defaults[`${day}ClosingTime`] = "18:00:00";
      closed[`${day}OpeningTime`] = "00:00:00";
      closed[`${day}ClosingTime`] = "00:00:00";
    }
    assert.deepEqual(formatOpeningHours(mapOpeningHours({ id: "x", ...defaults }) ?? []), [
      { label: "Montag–Sonntag", text: "10:00–18:00 Uhr" },
    ]);
    assert.deepEqual(formatOpeningHours(mapOpeningHours({ id: "x", ...closed }) ?? []), [
      { label: "Montag–Sonntag", text: "Geschlossen" },
    ]);
  });
});

describe("contact details", () => {
  it("builds tel links from the phone number as entered", () => {
    assert.equal(phoneHref("0174 6868111"), "tel:01746868111");
    assert.equal(phoneHref("+49 (89) 123-456"), "tel:+4989123456");
  });

  it("reads phone and email from the studio and drops invalid values", async () => {
    const realFetch = globalThis.fetch;
    const respond = (body: unknown) =>
      (globalThis.fetch = (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch);
    try {
      respond(studioResponse({ phone: "0174 6868111", email: "hallo@example.test" }));
      const studio = await fetchStudio("x", "https://api.example.test");
      assert.equal(studio.phone, "0174 6868111");
      assert.equal(studio.email, "hallo@example.test");

      respond(studioResponse({ phone: "<script>", email: "not an email" }));
      const invalid = await fetchStudio("x", "https://api.example.test");
      assert.equal(invalid.phone, undefined);
      assert.equal(invalid.email, undefined);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("prefers values written in the salon config", () => {
    const config = { contact: { phone: "030 1", email: "a@b.de" } } as SalonConfig;
    assert.deepEqual(contactOf(config, { phone: "0174 1", email: "x@y.de" }), { phone: "030 1", email: "a@b.de" });
    const empty = { contact: {} } as SalonConfig;
    assert.deepEqual(contactOf(empty, { phone: "0174 1" }), { phone: "0174 1" });
    assert.deepEqual(contactOf(empty, {}), {});
  });
});

describe("fetchStudio and fetchPriceList", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("reads the studio id and hours, then posts the id to the services endpoint", async () => {
    const calls: { url: string; method?: string; body?: unknown }[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method, body: init?.body });
      const json = url.includes("/studio/") ? studioResponse() : { results: [] };
      return new Response(JSON.stringify(json), { status: 200 });
    }) as typeof fetch;

    const studio = await fetchStudio("be nails", "https://api.example.test/");
    await fetchPriceList(studio.id, "https://api.example.test/");

    assert.equal(studio.id, "studio-1");
    assert.equal(studio.openingHours?.length, 7);
    assert.equal(calls[0]?.url, "https://api.example.test/studio/be%20nails");
    assert.equal(calls[1]?.url, "https://api.example.test/services/get-by-studio");
    assert.equal(calls[1]?.method, "POST");
    assert.equal(calls[1]?.body, JSON.stringify({ studioId: "studio-1" }));
  });

  it("fails on HTTP errors and a missing studio id", async () => {
    globalThis.fetch = (async () => new Response("{}", { status: 404 })) as typeof fetch;
    await assert.rejects(fetchStudio("x", "https://api.example.test"), DuriBookingError);
    await assert.rejects(fetchPriceList("x", "https://api.example.test"), DuriBookingError);

    globalThis.fetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
    await assert.rejects(fetchStudio("x", "https://api.example.test"), /no id/);
  });
});

describe("getPriceList and getStudioProfile", () => {
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  afterEach(() => {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    delete process.env.DATA_STRICT;
  });

  const salon = (slug: string) =>
    ({ slug, duriBooking: { placeSlug: slug, bookingUrl: "https://example.test" } }) as SalonConfig;

  it("fall back to empty results when the API fails", async () => {
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as typeof fetch;
    console.warn = () => {};
    assert.deepEqual(await getPriceList(salon("lenient")), { currency: "EUR", categories: [] });
    assert.deepEqual(await getStudioProfile(salon("lenient")), {});
  });

  it("throw in strict mode so a broken build is not deployed", async () => {
    process.env.DATA_STRICT = "1";
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as typeof fetch;
    await assert.rejects(getPriceList(salon("strict")), DuriBookingError);
    await assert.rejects(getStudioProfile(salon("strict")), DuriBookingError);
  });

  it("fetch the studio only once for prices and hours", async () => {
    let studioCalls = 0;
    globalThis.fetch = (async (url: string) => {
      if (url.includes("/studio/")) studioCalls++;
      const service = { name: "Natur", price: 40, durationInMinutes: 60, enabled: 1, internal: 0 };
      const json = url.includes("/studio/")
        ? studioResponse()
        : { results: [{ name: "A", serviceGroups: [{ name: "B", services: [service] }] }] };
      return new Response(JSON.stringify(json), { status: 200 });
    }) as typeof fetch;

    assert.equal((await getPriceList(salon("shared"))).categories.length, 1);
    assert.equal((await getStudioProfile(salon("shared"))).openingHours?.length, 7);
    assert.equal(studioCalls, 1);
  });

  it("report an empty profile without failing the build when the studio publishes nothing", async () => {
    process.env.DATA_STRICT = "1";
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ id: "studio-1" }), { status: 200 })) as typeof fetch;
    assert.deepEqual(await getStudioProfile(salon("no-hours")), {});
  });
});
