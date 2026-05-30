export async function loader() {
  const baseUrl = "https://v-flow-ai.com";
  const urls = [
    { loc: baseUrl, priority: "1.0" },
    { loc: `${baseUrl}/landing`, priority: "0.9" },
    { loc: `${baseUrl}/landing/single-voice`, priority: "0.7" },
    { loc: `${baseUrl}/landing/prime-scenes`, priority: "0.7" },
    { loc: `${baseUrl}/landing/direction`, priority: "0.7" },
    { loc: `${baseUrl}/billing`, priority: "0.6" },
    { loc: `${baseUrl}/legal`, priority: "0.5" },
  ];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${urls.map(u => `<url><loc>${u.loc}</loc><priority>${u.priority}</priority></url>`).join('\n  ')}
</urlset>`;

  return new Response(sitemap, {
    headers: { "Content-Type": "application/xml" },
  });
}
