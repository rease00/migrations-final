export async function loader() {
  const baseUrl = "https://v-flow-ai.com";
  const urls = [
    // Core pages
    { loc: baseUrl, priority: "1.0", changefreq: "weekly" },
    { loc: `${baseUrl}/landing`, priority: "0.9", changefreq: "weekly" },
    { loc: `${baseUrl}/landing/single-voice`, priority: "0.7", changefreq: "monthly" },
    { loc: `${baseUrl}/landing/multi-voice`, priority: "0.7", changefreq: "monthly" },
    { loc: `${baseUrl}/landing/prime-scenes`, priority: "0.7", changefreq: "monthly" },
    { loc: `${baseUrl}/landing/direction`, priority: "0.7", changefreq: "monthly" },

    // Auth
    { loc: `${baseUrl}/app/login`, priority: "0.6", changefreq: "monthly" },

    // Billing
    { loc: `${baseUrl}/billing`, priority: "0.6", changefreq: "monthly" },

    // Legal pages
    { loc: `${baseUrl}/legal`, priority: "0.5", changefreq: "monthly" },
    { loc: `${baseUrl}/legal/terms`, priority: "0.4", changefreq: "yearly" },
    { loc: `${baseUrl}/legal/privacy`, priority: "0.4", changefreq: "yearly" },
    { loc: `${baseUrl}/legal/acceptable-use`, priority: "0.4", changefreq: "yearly" },
    { loc: `${baseUrl}/legal/cookies`, priority: "0.4", changefreq: "yearly" },
    { loc: `${baseUrl}/legal/billing-refunds`, priority: "0.4", changefreq: "yearly" },
    { loc: `${baseUrl}/legal/copyright`, priority: "0.4", changefreq: "yearly" },

    // Other
    { loc: `${baseUrl}/offline`, priority: "0.3", changefreq: "monthly" },
  ];

  const now = new Date().toISOString().split('T')[0];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <priority>${u.priority}</priority>
    <changefreq>${u.changefreq}</changefreq>
    <lastmod>${now}</lastmod>
  </url>`).join('\n')}
</urlset>`;

  return new Response(sitemap, {
    headers: { "Content-Type": "application/xml" },
  });
}
