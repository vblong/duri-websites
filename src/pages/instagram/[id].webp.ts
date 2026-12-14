import type { APIRoute, GetStaticPaths } from "astro";
import { loadSalon } from "../../config/load-salon";
import { getInstagramFeed } from "../../integrations/instagram";

// Re-hosts the gallery images so the page never depends on Instagram's expiring CDN URLs.
export const getStaticPaths = (async () => {
  const config = await loadSalon();
  if (!config.features.instagramGallery) return [];
  const feed = await getInstagramFeed(config);
  return feed.media.map((item) => ({
    params: { id: item.id },
    props: { bytes: feed.images.get(item.id) as Uint8Array },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.bytes as Uint8Array<ArrayBuffer>, {
    headers: { "Content-Type": "image/webp" },
  });
