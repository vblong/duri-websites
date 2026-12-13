export interface InstagramMedia {
  id: string;
  type: "IMAGE" | "CAROUSEL_ALBUM" | "VIDEO";
  mediaUrl: string;
  permalink: string;
  altText: string;
}
