# _recycle/ — Deprecated Code Archive

This folder contains code that has been removed from the active codebase but preserved for reference.

## Contents

| Folder | Original Location | Reason for Removal |
|--------|-------------------|-------------------|
| `tts-economy-tier/` | `frontend/src/server/services/tts-router.ts` | Unused TTS model (gemini-2.5-flash-lite-tts) |
| `email-resend/` | `frontend/src/server/email/` | Replaced by Gmail API (Google Workspace) |
| `razorpay-webhook-old/` | `frontend/app/routes/helpers/razorpayWebhook.ts` | Duplicate of billingWebhook.ts |
| `stripe/` | Various | Stripe has been fully removed; Razorpay is sole provider |
| `old-type-files/` | `frontend/src/types.ts` etc. | Duplicate type definitions |

**Policy:** Code in `_recycle/` is NOT imported or used by the active codebase. It exists for historical reference only.
