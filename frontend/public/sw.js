/**
 * Voice Flow service worker — minimal, dependency-free.
 * Strategy:
 *   - precache the app shell on install
 *   - network-first for HTML (always show fresh app)
 *   - stale-while-revalidate for /assets/* (cheap, fast)
 *   - cache-first for audio files (instant replay + offline)
 *   - network-first with timeout for API requests (fresh data with offline fallback)
 *   - offline fallback to cached `/offline`
 *
 * Audio caching handles both first-party `/audio/` paths and external
 * CDN origins (r2.dev, cloudflarestorage.com) used for signed R2 URLs.
 *
 * Bumps `CACHE_VERSION` on deploy to invalidate old assets.
 */

const CACHE_VERSION = "vf-v1";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;
const AUDIO_CACHE = "vf-audio-v1";
const API_CACHE = "vf-api-v1";

const SHELL_URLS = ["/", "/offline", "/manifest.webmanifest"];

// Match audio URLs: first-party /audio/ path, common audio extensions,
// and external CDN origins used for signed R2 audio URLs.
const AUDIO_URL_PATTERNS = [
  /\/audio\//,
  /\.(wav|mp3|ogg|m4a|flac|webm)$/,
  /r2\.dev/,
  /cloudflarestorage/,
  /^blob:/,
];

// ── Caching Strategies ──────────────────────────────────────────────

/**
 * Cache-first strategy: respond from cache immediately, refresh in background.
 * Ideal for audio files where instant replay is critical.
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    // Fire-and-forget refresh in background — user gets instant response
    fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response);
      })
      .catch(() => {});
    return cached;
  }
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

/**
 * Network-first with timeout: try the network for `timeoutMs`, fall back to cache.
 * Ideal for API requests where freshness matters but offline fallback is acceptable.
 */
async function networkFirstWithTimeout(request, timeoutMs) {
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), timeoutMs),
  );
  try {
    const response = await Promise.race([fetch(request), timeoutPromise]);
    if (response.ok) {
      const cache = await caches.open(API_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(API_CACHE);
    const cached = await cache.match(request);
    return (
      cached ||
      new Response(JSON.stringify({ error: "offline" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      })
    );
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                !k.startsWith(CACHE_VERSION) &&
                k !== AUDIO_CACHE &&
                k !== API_CACHE,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // blob: URLs are handled directly by the browser and cannot be cached
  // by the Service Worker. Pass them through without interception.
  if (url.protocol === "blob:") return;

  // ── Audio files: cache-first for instant replay ──────────────
  if (
    AUDIO_URL_PATTERNS.some(
      (p) => p.test(url.pathname) || p.test(url.hostname),
    )
  ) {
    event.respondWith(cacheFirst(req, AUDIO_CACHE));
    return;
  }

  // ── Cross-origin requests (non-audio): pass through ──────────
  if (url.origin !== self.location.origin) return;

  // ── API requests: network-first with 3s timeout ─────────────
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirstWithTimeout(req, 3000));
    return;
  }

  // ── HTML: network first, fall back to shell cache, then offline page.
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match("/offline")),
        ),
    );
    return;
  }

  // ── Static Vite assets: stale-while-revalidate.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          const fetcher = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || fetcher;
        }),
      ),
    );
    return;
  }

  // ── First-party media (icons, etc.): cache-first.
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            }),
        ),
      ),
    );
  }
});

// ── TTS Job Polling ─────────────────────────────────────────────
// Maps polling jobId → setTimeout timerId for active background polls.
const pollingJobs = new Map();

// ── Message Handler ─────────────────────────────────────────────
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg?.type) return;

  switch (msg.type) {
    // ── Client-triggered cache busts (e.g., on logout) ──────
    case "VF_CLEAR_CACHE": {
      event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))),
      );
      break;
    }

    // ── Allow the client to trigger skipWaiting for SW updates ──
    case "SKIP_WAITING": {
      self.skipWaiting();
      break;
    }

    // ── Start background TTS job polling ────────────────────
    case "START_POLLING": {
      const { jobId, pollUrl, intervalMs = 2000 } = msg;

      // Clear existing poll for this job
      if (pollingJobs.has(jobId)) {
        clearTimeout(pollingJobs.get(jobId));
      }

      async function poll() {
        try {
          const response = await fetch(pollUrl);
          const data = await response.json();

          const status = String(data?.status || "").trim().toLowerCase();
          if (status === "completed" || status === "failed" || status === "cancelled") {
            // Job finished — notify all clients
            const clients = await self.clients.matchAll();
            clients.forEach((client) => {
              client.postMessage({
                type: "TTS_JOB_COMPLETE",
                jobId,
                status,
                data,
              });
            });
            pollingJobs.delete(jobId);
          } else {
            // Still processing — schedule next poll
            const timerId = setTimeout(poll, intervalMs);
            pollingJobs.set(jobId, timerId);
          }
        } catch (err) {
          // Network error — retry with backoff (capped at 30s)
          const backoffMs = Math.min(intervalMs * 2, 30000);
          const timerId = setTimeout(poll, backoffMs);
          pollingJobs.set(jobId, timerId);
        }
      }

      // Start first poll (small delay to avoid immediate burst)
      const timerId = setTimeout(poll, 500);
      pollingJobs.set(jobId, timerId);
      break;
    }

    // ── Stop polling a specific TTS job ─────────────────────
    case "STOP_POLLING": {
      const { jobId: stopJobId } = msg;
      if (pollingJobs.has(stopJobId)) {
        clearTimeout(pollingJobs.get(stopJobId));
        pollingJobs.delete(stopJobId);
      }
      break;
    }

    // ── Stop all active polling jobs ────────────────────────
    case "STOP_ALL_POLLING": {
      pollingJobs.forEach((timerId) => clearTimeout(timerId));
      pollingJobs.clear();
      break;
    }
  }
});

// Clean up polling jobs when all clients disconnect (e.g. browser closed)
self.addEventListener("messageerror", () => {
  pollingJobs.forEach((timerId) => clearTimeout(timerId));
  pollingJobs.clear();
});
