/**
 * Receipt Display Route — Serves billing receipts as printable HTML.
 *
 * GET /api/v2/billing/receipt/:sessionId
 *
 * Reads the receipt JSON from the BILLING_RECEIPTS R2 bucket and renders
 * it using the same professional HTML template used for email receipts.
 * Users can print/save-as-PDF from their browser.
 *
 * Auth: Requires valid user session + ownership match.
 */

import { createLogger } from "../../../src/server/observability/logger";
import { asString, asPositiveNumber, currentIso } from "./billingHelpers";

const receiptLog = createLogger("billing.receipt-view");
import { renderReceiptEmail } from "../../../src/server/email/templates";
import { getTursoClient } from '@/shared/db/client';

interface Env {
  BILLING_RECEIPTS?: {
    get: (key: string) => Promise<{ body: ReadableStream | null } | null>;
  };
}

/**
 * Fetch a receipt from R2 and render as HTML.
 */
export async function handleReceiptView(
  request: Request,
  uid: string,
  sessionId: string,
): Promise<Response> {
  if (!sessionId) {
    return new Response('Missing receipt ID', { status: 400 });
  }

  // Get R2 binding from global runtime bindings
  const g = globalThis as unknown as { __vfRuntimeBindings?: Record<string, unknown> };
  const bucket = (g.__vfRuntimeBindings ?? {}) as Env;

  if (!bucket.BILLING_RECEIPTS) {
    return new Response('Receipt storage not available', { status: 503 });
  }

  try {
    const key = `receipts/${uid}/${sessionId}.json`;
    const object = await bucket.BILLING_RECEIPTS.get(key);

    if (!object) {
      return new Response('Receipt not found', { status: 404 });
    }

    const reader = object.body?.getReader();
    if (!reader) {
      return new Response('Receipt data unavailable', { status: 500 });
    }

    const decoder = new TextDecoder();
    let receiptData = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      receiptData += decoder.decode(value, { stream: true });
    }
    receiptData += decoder.decode();

    let receipt: Record<string, any>;
    try {
      receipt = JSON.parse(receiptData);
    } catch {
      return new Response("Invalid receipt data", { status: 500 });
    }
    const amountTotal = asPositiveNumber(receipt.amountTotal);
    const amountFormatted = `${String(receipt.currency || 'INR').toUpperCase()} ${(amountTotal / 100).toFixed(2)}`;

    const { html } = renderReceiptEmail({
      receiptId: sessionId,
      uid,
      userEmail: String(receipt.customerEmail || uid),
      userName: 'Valued Customer',
      planName: String(receipt.kind || 'Purchase'),
      amount: amountTotal / 100,
      currency: String(receipt.currency || 'INR').toUpperCase(),
      amountFormatted,
      paymentMethod: 'Card',
      paymentGateway: 'Razorpay',
      status: 'completed',
      createdAt: String(receipt.createdAt),
      createdAtFormatted: new Date().toLocaleDateString('en-IN', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      }),
      receiptUrl: `/app/account?tab=billing`,
    });

    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, max-age=3600, immutable',
      },
    });
  } catch (err) {
    receiptLog.error('receipt_load_failed', { error: String(err) });
    return new Response('Failed to load receipt', { status: 500 });
  }
}
