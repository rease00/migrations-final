import type { Config } from "@react-router/dev/config";

/**
 * Landing app — SSR enabled for SEO-critical public pages.
 * All routes are server-rendered at the edge for crawlers.
 */
export default {
  ssr: true,
} satisfies Config;
