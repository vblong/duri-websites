import type { APIRoute } from "astro";
import { loadSalon } from "../config/load-salon";

export const GET: APIRoute = async () => {
  const config = await loadSalon();
  const urls = ["/", "/impressum", "/datenschutz"];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((path) => `  <url><loc>https://${config.domain}${path}</loc></url>`).join("\n")}
</urlset>`;

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
