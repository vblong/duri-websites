import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import sharp from "sharp";
import { fetchInstagramFeed, getInstagramFeed, InstagramError, instagramUsername, mapMedia } from "./instagram.ts";
import type { SalonConfig } from "../types/salon-config";

const SECRET = "EAAsecrettoken123";

const post = (overrides: Record<string, unknown> = {}) => ({
  id: "1",
  media_type: "IMAGE",
  media_url: "https://cdn.example.test/1.jpg",
  permalink: "https://www.instagram.com/p/abc/",
  timestamp: "2026-12-14T16:22:03+0000",
  ...overrides,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const salon = (slug: string, instagram?: string) =>
  ({
    slug,
    social: { instagram },
    duriBooking: { placeSlug: slug, bookingUrl: "https://example.test" },
  }) as SalonConfig;

describe("mapMedia", () => {
  it("keeps usable items, uses thumbnails for videos and limits the count", () => {
    const result = mapMedia(
      {
        data: [
          post({ id: "a", caption: "Neue Farben\n#nails" }),
          post({ id: "b", media_type: "VIDEO", media_url: "https://cdn.example.test/v.mp4", thumbnail_url: "https://cdn.example.test/v.jpg" }),
          post({ id: "c", media_type: "VIDEO", thumbnail_url: undefined }),
          post({ id: "d", media_url: "http://insecure.example.test/d.jpg" }),
          post({ id: "e", media_type: "STORY" }),
          post({ id: "f", media_type: "CAROUSEL_ALBUM" }),
          post({ id: "g" }),
        ],
      },
      3,
    );

    assert.deepEqual(
      result.map((item) => [item.id, item.sourceUrl, item.altText]),
      [
        ["a", "https://cdn.example.test/1.jpg", "Neue Farben"],
        ["b", "https://cdn.example.test/v.jpg", "Beitrag auf Instagram"],
        ["f", "https://cdn.example.test/1.jpg", "Beitrag auf Instagram"],
      ],
    );
  });

  it("rejects responses without a data list", () => {
    assert.throws(() => mapMedia({ error: {} }), InstagramError);
    assert.throws(() => mapMedia(undefined), InstagramError);
  });
});

describe("instagramUsername", () => {
  it("reads the profile name from the Instagram link", () => {
    assert.equal(instagramUsername(salon("x", "https://www.instagram.com/be.nails_munich/")), "be.nails_munich");
    assert.equal(instagramUsername(salon("x", "https://instagram.com/benails?hl=de")), "benails");
  });

  it("ignores missing, foreign and malformed links", () => {
    for (const link of [undefined, "", "https://example.com/benails", "not a url", "https://www.instagram.com/"]) {
      assert.equal(instagramUsername(salon("x", link)), undefined, String(link));
    }
  });
});

describe("fetchInstagramFeed", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("queries Business Discovery as our own account and re-hosts images as WebP without leaking the token", async () => {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#006C6D" } }).png().toBuffer();
    const calls: { url: string; authorization?: string }[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, authorization: headers.authorization });
      if (url.includes("assigned_instagram_accounts")) return json({ data: [{ id: "1784" }] });
      if (url.includes("business_discovery")) return json({ business_discovery: { media: { data: [post()] } } });
      return new Response(png, { status: 200 });
    }) as typeof fetch;

    const feed = await fetchInstagramFeed(SECRET, "be.nails");

    assert.equal(feed.media[0]?.imageUrl, "/instagram/1.webp");
    assert.equal(Buffer.from(feed.images.get("1") ?? []).subarray(8, 12).toString(), "WEBP");
    assert.ok(calls[1]?.url.includes("/1784?fields=business_discovery.username(be.nails)"));
    assert.ok(calls.every((call) => !call.url.includes(SECRET)));
    assert.equal(calls[0]?.authorization, `Bearer ${SECRET}`);
  });

  it("skips discovery of the own account when INSTAGRAM_ACCOUNT_ID is given", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(url);
      return json({ business_discovery: { media: { data: [] } } });
    }) as typeof fetch;

    await fetchInstagramFeed(SECRET, "be.nails", "1784");
    assert.equal(urls.length, 1);
    assert.ok(urls[0]?.includes("/1784?"));
  });

  it("asks for an explicit account id when the token covers several accounts", async () => {
    globalThis.fetch = (async () => json({ data: [{ id: "1" }, { id: "2" }] })) as typeof fetch;
    await assert.rejects(fetchInstagramFeed(SECRET, "be.nails"), /INSTAGRAM_ACCOUNT_ID/);
  });

  it("explains an invalid token and redacts it from the message", async () => {
    globalThis.fetch = (async () =>
      json({ error: { code: 190, message: `Invalid token ${SECRET}` } }, 400)) as typeof fetch;
    await assert.rejects(fetchInstagramFeed(SECRET, "be.nails", "1784"), (error: Error) => {
      assert.match(error.message, /invalid/);
      assert.ok(!error.message.includes(SECRET));
      return true;
    });
  });

  it("points to the missing permission for error code 10", async () => {
    globalThis.fetch = (async () => json({ error: { code: 10, message: "no permission" } }, 400)) as typeof fetch;
    await assert.rejects(fetchInstagramFeed(SECRET, "be.nails", "1784"), /instagram_manage_insights/);
  });
});

describe("getInstagramFeed", () => {
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  const realInfo = console.info;
  afterEach(() => {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    console.info = realInfo;
    delete process.env.INSTAGRAM_ACCESS_TOKEN;
    delete process.env.DATA_STRICT;
  });

  it("shows the placeholder without calling the API when the token or profile is missing, even in strict mode", async () => {
    process.env.DATA_STRICT = "1";
    console.info = () => {};
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return json({});
    }) as typeof fetch;

    assert.deepEqual((await getInstagramFeed(salon("no-token", "https://www.instagram.com/a/"))).media, []);
    process.env.INSTAGRAM_ACCESS_TOKEN = SECRET;
    assert.deepEqual((await getInstagramFeed(salon("no-profile"))).media, []);
    assert.equal(called, false);
  });

  it("falls back to the placeholder when the API fails, but throws in strict mode", async () => {
    process.env.INSTAGRAM_ACCESS_TOKEN = SECRET;
    globalThis.fetch = (async () => json({ error: { code: 190, message: "bad" } }, 400)) as typeof fetch;
    const link = "https://www.instagram.com/be.nails/";

    console.warn = () => {};
    assert.deepEqual((await getInstagramFeed(salon("lenient-ig", link))).media, []);

    process.env.DATA_STRICT = "1";
    await assert.rejects(getInstagramFeed(salon("strict-ig", link)), InstagramError);
  });
});
