/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_BETTER_AUTH_URL?: string
  readonly VITE_AUTH_EMAIL_VERIFY_CONTINUE_URL?: string
  readonly VITE_FRONTEND_ERROR_SAMPLE_RATE?: string
  readonly VITE_POSTHOG_KEY?: string
  readonly VITE_GA_MEASUREMENT_ID?: string
  readonly VITE_SENTRY_DSN?: string
  readonly VITE_STRIPE_PUBLISHABLE_KEY?: string
  readonly VITE_RAZORPAY_KEY_ID?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  readonly VITE_APP_ENV?: string
  readonly VITE_SENTRY_ENVIRONMENT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}