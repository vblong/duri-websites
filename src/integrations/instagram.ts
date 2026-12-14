import sharp from "sharp";
import type { InstagramFeed, InstagramMedia } from "../types/instagram";
import type { SalonConfig } from "../types/salon-config";

const API_BASE_URL = "https://graph.facebook.com/v27.0";
const GALLERY_SIZE = 6;
// Ask for more than needed because some items (for example videos without a thumbnail) are unusable.
const FETCH_LIMIT = 12;
const IMAGE_WIDTH = 720;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 1_000;
const ATTEMPTS = 2;

export class InstagramError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable = false) {
    super(message);
    this.retryable = retryable;
  }
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const isHttps = (value: string): boolean => value.startsWith("https://");

function altTextFor(caption: unknown): string {
  const firstLine = asText(caption).split(/\r?\n/)[0]?.trim() ?? "";
  if (!firstLine) return "Beitrag auf Instagram";
  return firstLine.length > 120 ? `${firstLine.slice(0, 117)}...` : firstLine;
}

export interface MediaSource extends Omit<InstagramMedia, "imageUrl"> {
  sourceUrl: string;
}

/** Picks the usable items from a media list (`{ data: [...] }`). Throws if it has an unexpected shape. */
export function mapMedia(payload: unknown, limit = GALLERY_SIZE): MediaSource[] {
  if (!isObject(payload) || !Array.isArray(payload.data)) {
    throw new InstagramError("Unexpected media response: `data` is not a list");
  }

  const items: MediaSource[] = [];
  for (const raw of payload.data) {
    if (!isObject(raw)) continue;
    const type = raw.media_type;
    if (type !== "IMAGE" && type !== "CAROUSEL_ALBUM" && type !== "VIDEO") continue;

    // Videos expose a still image as thumbnail_url; carousels expose the cover as media_url.
    const sourceUrl = asText(type === "VIDEO" ? raw.thumbnail_url : raw.media_url);
    const permalink = asText(raw.permalink);
    const id = asText(raw.id);
    if (!id || !isHttps(sourceUrl) || !isHttps(permalink)) continue;

    items.push({ id, type, permalink, altText: altTextFor(raw.caption), sourceUrl });
    if (items.length === limit) break;
  }
  return items;
}

/** Extracts the profile name from `social.instagram` (https://www.instagram.com/<username>/). */
export function instagramUsername(config: SalonConfig): string | undefined {
  const link = config.social.instagram;
  if (!link) return undefined;
  try {
    const url = new URL(link);
    if (!/(^|\.)instagram\.com$/.test(url.hostname)) return undefined;
    const name = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return /^[A-Za-z0-9._]{1,30}$/.test(name) ? name : undefined;
  } catch {
    return undefined;
  }
}

async function requestJson(path: string, token: string): Promise<unknown> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;
  try {
    // The token goes into a header so it never appears in URLs or error messages.
    response = await fetch(url, {
      headers: { accept: "application/json", authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new InstagramError(`Instagram API request failed: ${(error as Error).message}`, true);
  }

  if (response.ok) return response.json();

  let detail = "";
  let code: unknown;
  try {
    const body: unknown = await response.json();
    if (isObject(body) && isObject(body.error)) {
      code = body.error.code;
      detail = asText(body.error.message).replaceAll(token, "[redacted]");
    }
  } catch {
    // Non-JSON error body; the status code is enough.
  }

  const hint =
    code === 190
      ? " The access token is invalid; generate a new one."
      : code === 10
        ? " The token lacks a permission (instagram_basic and instagram_manage_insights are needed)."
        : "";
  throw new InstagramError(
    `Instagram API returned HTTP ${response.status}${code ? ` (code ${String(code)})` : ""}: ${detail}${hint}`,
    response.status >= 500 || response.status === 429,
  );
}

async function downloadAsWebp(sourceUrl: string): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetch(sourceUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    throw new InstagramError(`Image download failed: ${(error as Error).message}`, true);
  }
  if (!response.ok) {
    throw new InstagramError(`Image download failed with HTTP ${response.status}`, response.status >= 500);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) throw new InstagramError("Image is unexpectedly large");

  return sharp(bytes)
    .rotate()
    .resize({ width: IMAGE_WIDTH, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}

/**
 * Reads the public posts of a professional account with Business Discovery. The token belongs to our own
 * Instagram account (`ownAccountId`), so salons do not have to authorize anything.
 */
export async function fetchInstagramFeed(
  token: string,
  username: string,
  ownAccountId?: string,
): Promise<InstagramFeed> {
  let igId = ownAccountId;
  if (!igId) {
    const accounts = await requestJson("/me/assigned_instagram_accounts?fields=id,username", token);
    const list = isObject(accounts) && Array.isArray(accounts.data) ? accounts.data.filter(isObject) : [];
    if (list.length !== 1) {
      throw new InstagramError(
        list.length === 0
          ? "The token has no Instagram account assigned"
          : "The token covers several Instagram accounts; set INSTAGRAM_ACCOUNT_ID",
      );
    }
    igId = asText(list[0]?.id);
  }
  if (!/^\d+$/.test(igId ?? "")) throw new InstagramError("Invalid Instagram account id");

  const fields = "id,media_type,media_url,thumbnail_url,permalink,timestamp,caption";
  const query = `business_discovery.username(${username}){media.limit(${FETCH_LIMIT}){${fields}}}`;
  const payload = await requestJson(`/${igId}?fields=${query}`, token);
  const discovery = isObject(payload) ? payload.business_discovery : undefined;
  const sources = mapMedia(isObject(discovery) ? discovery.media : undefined);

  const media: InstagramMedia[] = [];
  const images = new Map<string, Uint8Array>();
  for (const source of sources) {
    const { sourceUrl, ...item } = source;
    images.set(item.id, await downloadAsWebp(sourceUrl));
    // Images are re-hosted under the salon's own domain; Instagram CDN URLs expire.
    media.push({ ...item, imageUrl: `/instagram/${item.id}.webp` });
  }
  return { media, images };
}

async function withRetry<T>(task: () => Promise<T>): Promise<T> {
  let attempt = 1;
  for (;;) {
    try {
      return await task();
    } catch (error) {
      const retry = error instanceof InstagramError && error.retryable && attempt < ATTEMPTS;
      if (!retry) throw error;
      attempt++;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

const EMPTY_FEED: InstagramFeed = { media: [], images: new Map() };

async function load(config: SalonConfig): Promise<InstagramFeed> {
  const username = instagramUsername(config);
  if (!username) {
    console.info(`[instagram] ${config.slug}: no Instagram profile in social.instagram; showing the placeholder.`);
    return EMPTY_FEED;
  }
  const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!token) {
    console.info(`[instagram] ${config.slug}: INSTAGRAM_ACCESS_TOKEN is not set; showing the placeholder.`);
    return EMPTY_FEED;
  }
  try {
    const ownAccountId = process.env.INSTAGRAM_ACCOUNT_ID?.trim() || undefined;
    return await withRetry(() => fetchInstagramFeed(token, username, ownAccountId));
  } catch (error) {
    // DATA_STRICT=1 (deploy workflow): fail the build so the previous release stays online.
    if (process.env.DATA_STRICT === "1") throw error;
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[instagram] ${config.slug}: ${message}. Showing the placeholder.`);
    return EMPTY_FEED;
  }
}

const loads = new Map<string, Promise<InstagramFeed>>();

/** Fetched once per build and shared by the page and the image endpoint. */
export function getInstagramFeed(config: SalonConfig): Promise<InstagramFeed> {
  let result = loads.get(config.slug);
  if (!result) {
    result = load(config);
    loads.set(config.slug, result);
  }
  return result;
}
