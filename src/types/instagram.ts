export interface InstagramMedia {
  id: string;
  type: "IMAGE" | "CAROUSEL_ALBUM" | "VIDEO";
  /** Self-hosted copy of the image (absolute path on the salon's site). */
  imageUrl: string;
  permalink: string;
  altText: string;
}

export interface InstagramFeed {
  media: InstagramMedia[];
  /** Image bytes by media id, written out by the `/instagram/<id>.webp` endpoint. */
  images: Map<string, Uint8Array>;
}
