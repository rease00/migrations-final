# Cloudflare Optimization Settings

## Enable Brotli Compression
1. Go to Cloudflare Dashboard → Speed → Optimization
2. Enable "Brotli" compression
3. This reduces API JSON responses by 60-80%

## Enable Auto Minify
1. Cloudflare Dashboard → Speed → Optimization → Auto Minify
2. Enable for JavaScript, CSS, and HTML

## Enable Early Hints
1. Cloudflare Dashboard → Speed → Optimization → Early Hints
2. Enable for faster page loads

## Cache Configuration
- Static assets: already have `max-age=31536000, immutable` in _headers
- API responses: add Cache-Control headers via code (see FIX-06 in audit)
