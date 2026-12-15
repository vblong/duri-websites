import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { buildFavicons, pngToIco, renderFavicon } from "./favicon.ts";
import type { SalonConfig } from "../types/salon-config";

const PRIMARY = "#006C6D";

const solid = (width: number, height: number, background: Record<string, number>) =>
  sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();

async function pixel(png: Uint8Array, x: number, y: number) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

describe("pngToIco", () => {
  it("writes a valid single-image ICO header around the PNG", () => {
    const png = Buffer.from("png-bytes");
    const ico = Buffer.from(pngToIco(png, 32));
    assert.deepEqual([...ico.subarray(0, 6)], [0, 0, 1, 0, 1, 0]);
    assert.equal(ico[6], 32);
    assert.equal(ico[7], 32);
    assert.equal(ico.readUInt32LE(14), png.length);
    assert.equal(ico.readUInt32LE(18), 22);
    assert.equal(ico.subarray(22).toString(), "png-bytes");
  });
});

describe("renderFavicon", () => {
  it("turns a wide dark logo into a white silhouette on the brand color", async () => {
    const logo = await sharp({ create: { width: 400, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } })
      .png()
      .toBuffer();
    const png = await renderFavicon(logo, "logo", 100, PRIMARY, true);

    assert.deepEqual(await pixel(png, 2, 2), [0, 108, 109, 255]); // tile corner: brand color
    assert.deepEqual(await pixel(png, 50, 50), [255, 255, 255, 255]); // logo: white
    assert.equal((await sharp(png).metadata()).width, 100);
  });

  it("uses a supplied icon as it is and only flattens it when asked", async () => {
    const transparent = await solid(64, 64, { r: 10, g: 20, b: 30, alpha: 0 });
    assert.equal((await pixel(await renderFavicon(transparent, "icon", 32, PRIMARY, false), 1, 1))[3], 0);
    assert.deepEqual(await pixel(await renderFavicon(transparent, "icon", 32, PRIMARY, true), 1, 1), [0, 108, 109, 255]);
  });
});

describe("buildFavicons", () => {
  const salon = (assets: SalonConfig["assets"]) =>
    ({ slug: "x", theme: { primary: PRIMARY }, assets }) as SalonConfig;
  const reader = async (_slug: string, file: string) => solid(64, 64, { r: 0, g: 0, b: 0, alpha: 1 }).then((png) => {
    reads.push(file);
    return png;
  });
  const reads: string[] = [];

  it("prefers assets.favicon over the logo and returns an ICO plus an apple-touch icon", async () => {
    reads.length = 0;
    const set = await buildFavicons(salon({ favicon: "icon.png", logo: "logo.png" }), reader);
    assert.deepEqual(reads, ["icon.png"]);
    assert.deepEqual([...Buffer.from(set?.ico ?? []).subarray(0, 4)], [0, 0, 1, 0]);
    assert.equal((await sharp(set?.appleTouch).metadata()).width, 180);
  });

  it("falls back to the logo, and to nothing without either asset", async () => {
    reads.length = 0;
    assert.ok(await buildFavicons(salon({ logo: "logo.png" }), reader));
    assert.deepEqual(reads, ["logo.png"]);
    assert.equal(await buildFavicons(salon(undefined), reader), undefined);
  });
});
