// Cloudflare Image Resizing helper.
//
// Routes any image src through `/cdn-cgi/image/<options>/<path>` so the
// request is transformed at the edge (AVIF/WebP, width-aware resize,
// quality cap, optional fit/crop). Falls back to the original src for
// cases the worker cannot transform (SVG, data URIs, blobs, relative
// paths with no upstream, etc.) so the helper is safe to drop in
// anywhere a string `src` is accepted.

const CF_IMAGE_PREFIX = "/cdn-cgi/image/";

export interface CfImageOptions {
  width?: number;
  quality?: number;
  format?: "avif" | "webp" | "auto" | "json";
  fit?: "scale-down" | "contain" | "cover" | "crop" | "pad";
  height?: number;
  dpr?: number;
  metadata?: "keep" | "none" | "copyright" | "orientation";
}

const DEFAULT_OPTIONS: Required<Pick<CfImageOptions, "quality" | "format">> = {
  quality: 80,
  format: "avif",
};

const isRemoteHttp = (s: string): boolean => /^https?:\/\//i.test(s);

const isAlreadyRouted = (s: string): boolean => s.startsWith(CF_IMAGE_PREFIX);

const isPassThrough = (s: string): boolean => {
  if (!s) return true;
  const lower = s.toLowerCase();
  if (lower.startsWith("data:")) return true;
  if (lower.startsWith("blob:")) return true;
  // SVGs: CF Image Resizing doesn't transform SVG. Passing them through is
  // safe and avoids double-fetch from the worker.
  if (lower.endsWith(".svg")) return true;
  return false;
};

const buildOptions = (options: CfImageOptions = {}): string => {
  const parts: string[] = [];
  const width = options.width;
  if (width && width > 0) parts.push(`width=${Math.round(width)}`);
  if (options.height && options.height > 0)
    parts.push(`height=${Math.round(options.height)}`);
  parts.push(`quality=${options.quality ?? DEFAULT_OPTIONS.quality}`);
  parts.push(`format=${options.format ?? DEFAULT_OPTIONS.format}`);
  if (options.fit) parts.push(`fit=${options.fit}`);
  if (options.dpr && options.dpr > 0) parts.push(`dpr=${options.dpr}`);
  if (options.metadata) parts.push(`metadata=${options.metadata}`);
  return parts.join(",");
};

/**
 * Wrap an image `src` in the Cloudflare Image Resizing URL pattern.
 *
 * - `https://...` → routed as-is (CF worker fetches the origin and rewrites)
 * - `/local/path` → routed through the worker using the same path
 * - `data:`/`blob:`/SVG → returned untouched
 * - Already-routed (`/cdn-cgi/image/...`) → returned untouched
 * - Empty/null/undefined → returned untouched
 */
export const cfImage = (
  src: string | null | undefined,
  options: CfImageOptions = {},
): string => {
  if (!src) return src ?? "";
  if (isAlreadyRouted(src)) return src;
  if (isPassThrough(src)) return src;

  // In standalone dev (novel app, no Cloudflare worker), return the original URL
  const isStandaloneDev =
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith("/app/");
  if (isStandaloneDev) return src;

  const opts = buildOptions(options);
  if (isRemoteHttp(src)) {
    return `${CF_IMAGE_PREFIX}${opts}/${src}`;
  }
  // Local path: ensure single leading slash before the URL.
  const normalized = src.startsWith("/") ? src : `/${src}`;
  return `${CF_IMAGE_PREFIX}${opts}${normalized}`;
};
