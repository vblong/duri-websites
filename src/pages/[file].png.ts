import type { APIRoute, GetStaticPaths } from "astro";
import { loadSalon } from "../config/load-salon";
import { getFavicons } from "../integrations/favicon";

// Emits /apple-touch-icon.png, generated from the salon's favicon or logo (see src/integrations/favicon.ts).
export const getStaticPaths = (async () => {
  const icons = await getFavicons(await loadSalon());
  return icons ? [{ params: { file: "apple-touch-icon" }, props: { bytes: icons.appleTouch } }] : [];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(props.bytes as Uint8Array<ArrayBuffer>, { headers: { "Content-Type": "image/png" } });
