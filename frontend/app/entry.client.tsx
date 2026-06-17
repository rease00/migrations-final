import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import * as Sentry from "@sentry/react";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN || "",
  environment: import.meta.env.MODE || "production",
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: 0.1,
  enabled: !!import.meta.env.VITE_SENTRY_DSN,
});

// ── Service Worker Registration ─────────────────────────────────────
// Register the Service Worker for audio caching and offline support.
// Registration runs only in production builds to avoid cache interference
// during development.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js')
    .then((reg) => console.debug('[SW] Registered:', reg.scope))
    .catch((err) => console.debug('[SW] Registration failed:', err));
}

// ── Pre-warm SW Polling Bridge ─────────────────────────────────────
// Initialize the SW polling communication channel early so TTS job
// polling can use the Service Worker from the first generation instead
// of waiting for lazy initialization. Fire-and-forget — falls back to
// main-thread polling if SW is unavailable.
if ('serviceWorker' in navigator) {
  import('@/services/swPollingClient').then(({ initSwPolling }) => {
    initSwPolling().catch(() => {
      // SW polling bridge unavailable — main-thread fallback will be used.
    });
  });
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <Sentry.ErrorBoundary fallback={<div className="flex min-h-screen items-center justify-center bg-[#0a0a0f]"><p className="text-vf-text-secondary">Something went wrong. Please refresh the page.</p></div>}>
        <HydratedRouter />
      </Sentry.ErrorBoundary>
    </StrictMode>
  );
});
