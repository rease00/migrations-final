/**
 * Sitemap route — dynamically generated sitemap.xml
 *
 * Returns a sitemap listing all public landing pages and key static routes
 * for search engine crawlers. Automatically uses the request origin so it
 * works in both local dev and production.
 */
export const loader = ({ request }: { request: Request }) => {
  const origin = new URL(request.url).origin;

  // Public pages with change frequency and priority
  const pages = [
    { path: "/", changefreq: "daily", priority: 1.0 },
    { path: "/landing", changefreq: "daily", priority: 1.0 },
    { path: "/billing", changefreq: "weekly", priority: 0.8 },
    { path: "/legal", changefreq: "monthly", priority: 0.3 },
    { path: "/legal/terms", changefreq: "monthly", priority: 0.3 },
    { path: "/legal/privacy", changefreq: "monthly", priority: 0.3 },
  ];

  const today = new Date().toISOString().slice(0, 10);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (page) => `  <url>
    <loc>${origin}${page.path}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority.toFixed(1)}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=3600",
    },
  });
};
