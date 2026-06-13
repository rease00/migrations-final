export async function loader() {
  const robots = `User-agent: *
Allow: /
Disallow: /app/
Disallow: /api/
Sitemap: https://v-flow-ai.com/sitemap.xml`;
  
  return new Response(robots, {
    headers: { "Content-Type": "text/plain" },
  });
}
