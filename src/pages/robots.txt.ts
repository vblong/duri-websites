import type { APIRoute } from "astro";
import { loadSalon } from "../config/load-salon";

export const GET: APIRoute = async () => {
  const config = await loadSalon();
  return new Response(
    `User-agent: *\nAllow: /\nSitemap: https://${config.domain}/sitemap.xml\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
};
