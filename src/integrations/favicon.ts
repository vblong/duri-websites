import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { SalonConfig } from "../types/salon-config";

export interface FaviconSet {
  /** favicon.ico (32x32). */
  ico: Uint8Array;
  /** apple-touch-icon.png (180x180, opaque). */
  appleTouch: Uint8Array;
}

/** Wraps a single PNG in an ICO container; every current browser reads PNG-in-ICO. */
export function pngToIco(png: Uint8Array, size: number): Uint8Array {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // image count
  header.writeUInt8(size >= 256 ? 0 : size, 6);
  header.writeUInt8(size >= 256 ? 0 : size, 7);
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18); // offset of the image data
  return Buffer.concat([header, png]);
}

/**
 * "icon": the source is already a square icon and is used as it is.
 * "logo": the source is a (usually wide) logo; it becomes a white silhouette centered on a tile in the
 *         brand color, mirroring how the header shows it on the primary color.
 */
export type FaviconSource = "icon" | "logo";

export async function renderFavicon(
  source: Uint8Array,
  kind: FaviconSource,
  size: number,
  background: string,
  opaque: boolean,
): Promise<Buffer> {
  if (kind === "icon") {
    const icon = sharp(source).resize(size, size, { fit: "cover" });
    return (opaque ? icon.flatten({ background }) : icon).png().toBuffer();
  }

  const inner = Math.round(size * 0.8);
  const silhouette = await sharp(source)
    .ensureAlpha()
    .linear([0, 0, 0, 1], [255, 255, 255, 0])
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: silhouette, gravity: "centre" }])
    .png()
    .toBuffer();
}

async function readSalonAsset(slug: string, file: string): Promise<Buffer> {
  const assets = path.resolve(process.cwd(), "salons", slug, "assets");
  const target = path.resolve(assets, file);
  if (!target.startsWith(assets + path.sep)) throw new Error(`Asset "${file}" is outside the assets folder.`);
  return readFile(target);
}

/** Favicons for the salon, or undefined when it has neither `assets.favicon` nor `assets.logo`. */
export async function buildFavicons(
  config: SalonConfig,
  readAsset: (slug: string, file: string) => Promise<Uint8Array> = readSalonAsset,
): Promise<FaviconSet | undefined> {
  const file = config.assets?.favicon ?? config.assets?.logo;
  if (!file) return undefined;

  const source = await readAsset(config.slug, file);
  const kind: FaviconSource = config.assets?.favicon ? "icon" : "logo";
  const background = config.theme.primary;
  return {
    ico: pngToIco(await renderFavicon(source, kind, 32, background, false), 32),
    appleTouch: await renderFavicon(source, kind, 180, background, true),
  };
}

const sets = new Map<string, Promise<FaviconSet | undefined>>();

/** Generated once per build and shared by the layout and the icon endpoints. */
export function getFavicons(config: SalonConfig): Promise<FaviconSet | undefined> {
  let result = sets.get(config.slug);
  if (!result) {
    result = buildFavicons(config);
    sets.set(config.slug, result);
  }
  return result;
}
