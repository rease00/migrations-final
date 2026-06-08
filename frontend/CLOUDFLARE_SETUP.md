# Cloudflare Setup — V-Flow AI Workspace

> **Audience:** DevOps / platform engineer provisioning the Cloudflare zone for the
> V-Flow AI marketing site + app shell, deployed on **Cloudflare Pages**.
> All settings below are configured in the **Cloudflare dashboard**, NOT in this repo.
> The code in this repo assumes the settings have been applied.

---

## 1. Polish (image optimization)

Polish is a free Cloudflare feature that compresses images on the fly and serves
WebP/AVIF to supporting browsers. V-Flow AI uses CF Image Resizing for hero/LCP
images, but Polish is the belt-and-suspenders safety net for every other image on
the zone.

### How to enable

1. Log in to <https://dash.cloudflare.com/> and select the **V-Flow AI** zone
   (e.g. `v-flow.ai`).
2. In the left sidebar, click **Speed → Optimization**.
3. Scroll to the **Image Optimization** section.
4. Set **Polish** to **Lossy + WebP** (recommended).
   - Use **Lossless** if you ship screenshots of UI where lossy artifacts would be
     visible in product copy. Lossy is fine for the marketing site.
5. Click **Save**.

### What this does

| Format served | When |
|---------------|------|
| WebP | All browsers that advertise `image/webp` (Chrome, Edge, Firefox, Safari 14+) |
| AVIF | Already handled by CF Image Resizing URLs in `index.html` and `app/root.tsx` |
| Original JPEG/PNG | Browsers without WebP support (legacy Safari, IE) |

### What is NOT touched

- Files in `/cdn-cgi/image/...` URLs — those are already resized and re-encoded
  by Image Resizing. Polish is a no-op on them.
- Files in `/icons/`, `/screenshots/`, `/brand-logo.svg` — already served
  long-cache from `_headers`.

### Verification

```bash
# After deploying, hit any image and check the response header
curl -sI https://v-flow.ai/og-landing.png | grep -i "cf-polish\|content-type"
# Expect: content-type: image/webp
#         cf-polish: lossy/webp
```

---

## 2. Image Resizing

V-Flow AI wraps the LCP candidate (`/og-landing.png`) and the brand logo in
`/cdn-cgi/image/...` URLs so CF can resize and re-encode them on the edge.
The `<img>` tags inside `frontend/index.html` and `frontend/app/root.tsx` use
this pattern.

### How to enable

1. Dashboard → **Speed → Optimization** (same page as Polish).
2. Scroll to **Image Optimization → Image Resizing**.
3. Toggle **Image Resizing** to **On**.
4. Keep **Metadata**: **Strip** (smaller responses).
5. Click **Save**.

### How it is used in this repo

| URL pattern | Where |
|-------------|-------|
| `/cdn-cgi/image/width=600,quality=80,format=avif/og-landing.png` | `frontend/app/root.tsx:79` (preload `imagesrcset`) |
| `/cdn-cgi/image/width=1200,quality=80,format=avif/og-landing.png` | `frontend/app/root.tsx:79`, `frontend/index.html:26` |
| `/cdn-cgi/image/width={w},quality=80,fit=cover/<url>` | Programmatic via `cfImage()` helper at `frontend/src/lib/cfImage.ts` |

For local dev, `cfImage()` falls back to the raw URL (no `/cdn-cgi/image/`
prefix) so unsized images ship to the local Vite server.

---

## 3. Auto Minify

1. Dashboard → **Speed → Optimization → Auto Minify**.
2. Enable **HTML**, **CSS**, and **JavaScript**.
3. Click **Save**.

Vite already minifies production builds, but Auto Minify catches the SSR HTML
shell.

---

## 4. Brotli compression

Brotli is on by default for every Cloudflare zone. To verify:

1. Dashboard → **Speed → Optimization → Content Optimization**.
2. Confirm **Brotli** is **On**.

---

## 5. HTTP/2 + HTTP/3 (QUIC)

1. Dashboard → **Network**.
2. Confirm **HTTP/2** is **On** and **HTTP/3 (QUIC)** is **On**.

---

## 6. Caching — let the `_headers` file win

`/frontend/public/_headers` is deployed automatically by Cloudflare Pages and
takes precedence over the dashboard **Caching → Configuration** rules for any
path it covers. Paths NOT covered by `_headers` fall back to the dashboard
**Browser Cache TTL** (recommended: **Respect Existing Headers**).

To verify:

1. Dashboard → **Caching → Configuration**.
2. **Browser Cache TTL** → **Respect Existing Headers**.
3. **Edge Cache TTL** → **2 hours** (for HTML, the `_headers` rule wins anyway).

---

## 7. Security headers

`frontend/public/_headers` sets these on `/*`:

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(self), geolocation=()
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

The HSTS preload header is a one-way commitment — once shipped, browsers will
refuse to connect over plain HTTP. Confirm HTTPS is enforced and the apex +
every subdomain has a valid cert before deploying.

---

## 8. Always Online

1. Dashboard → **Caching → Configuration**.
2. Confirm **Always Online** is **On** (default). Lets Cloudflare serve stale
   copies if the Pages build is temporarily down.

---

## 9. DNS

V-Flow AI deploys to **Cloudflare Pages**. The custom domain must be added in:

1. Pages project → **Custom domains** → **Set up a custom domain**.
2. Cloudflare will automatically create the CNAME and proxy through its edge.

---

## Verification checklist

After the first production deploy, run these against `https://v-flow.ai`:

```bash
# Polish
curl -sI https://v-flow.ai/og-landing.png | grep -i "cf-polish"
# Image Resizing
curl -sI "https://v-flow.ai/cdn-cgi/image/width=1200,quality=80,format=avif/og-landing.png" | head
# HSTS
curl -sI https://v-flow.ai/ | grep -i "strict-transport-security"
# Cache-Control on hashed asset
curl -sI https://v-flow.ai/brand-logo.svg | grep -i "cache-control"
# Image was served as WebP
curl -sI -H "Accept: image/webp" https://v-flow.ai/screenshots/landing.png | grep -i "content-type"
```

All five should return the expected header.

---

## Rollback

If Polish or Image Resizing break a screenshot on the marketing site, toggle the
respective dashboard switch off. No code change required — the `<img>` tags in
this repo will fall back to the raw URL on the next deploy.
