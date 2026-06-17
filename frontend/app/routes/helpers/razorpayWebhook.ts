import { getTursoClient } from "@/shared/db/client";
import { execute } from "@/shared/db/queries";
import { verifyRazorpaySignature, razorpayWebhookSecret } from "./razorpayHelpers";
import { storeBillingReceipt } from "../../../src/server/services/r2-lifecycle";
import { sendEmail } from "../../../src/server/email/service";
import { renderPaymentConfirmationEmail } from "../../../src/server/email/templates";
import { currentIso } from "./billingHelpers";

export async function handleRazorpayWebhook(
  request: Request,
  ctx?: { waitUntil: (promise: Promise<unknown>) => void },
  env?: Record<string, string | undefined>,
): Promise<Response> {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  const secret = razorpayWebhookSecret(env);

  if (secret && !(await verifyRazorpaySignature(rawBody, signature, secret))) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: Record<string, any>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const eventType = event.event || "";
  const eventId = String(event.id || "");

  if (eventType === "payment.captured") {
    const payment = event.payload?.payment?.entity;
    const notes = payment?.notes || {};
    const uid = String(notes.uid || "").trim();
    const amount = Number(payment.amount || 0) / 100; // paise → INR
    const orderId = String(payment.order_id || "");

    if (!uid || !orderId) return Response.json({ ok: true });

    const db = getTursoClient();
    const now = currentIso();

    // Deduplicate using event ID
    if (eventId) {
      const dedupResult = await execute(
        db,
        `INSERT INTO billing_webhook_events (id, type, payload_json, created_at)
         VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
        [eventId, eventType, rawBody, now]
      );
      if (dedupResult.changes === 0) {
        return Response.json({ ok: true, deduplicated: true });
      }
    }

    // AUTO-SET KYC STATUS TO VERIFIED
    await db.execute({
      sql: "UPDATE user_profiles SET kyc_status = 'verified', updated_at = ? WHERE uid = ? AND kyc_status = 'none'",
      args: [now, uid],
    });

    // Store receipt in R2 (fire-and-forget via ctx.waitUntil)
    const receiptPromise = storeBillingReceipt(env, uid, orderId, {
      eventId,
      type: eventType,
      kind: "razorpay_payment",
      uid,
      amountTotal: amount,
      currency: "INR",
      customerEmail: String(payment.email || ""),
      metadata: notes,
      createdAt: now,
    });
    if (ctx?.waitUntil) {
      ctx.waitUntil(receiptPromise);
    } else {
      receiptPromise.catch(() => {});
    }

    // Send confirmation email (fire-and-forget via ctx.waitUntil)
    const userEmail = String(payment.email || "");
    if (userEmail) {
      const emailPromise = (async () => {
        const { subject, html } = renderPaymentConfirmationEmail({
          transactionId: orderId,
          uid,
          userEmail,
          userName: String(notes.name || "Valued Customer"),
          amount,
          currency: "INR",
          amountFormatted: `₹${amount.toFixed(2)}`,
          paymentMethod: String(payment.method || "card"),
          paymentGateway: "Razorpay",
          status: "completed",
          createdAt: now,
          createdAtFormatted: new Date().toLocaleDateString("en-IN", {
            year: "numeric", month: "long", day: "numeric",
          }),
          description: `V-Flow AI ${String(notes.planKey || "Free")}`,
          receiptUrl: `/app/account?tab=billing`,
        });
        await sendEmail({ to: userEmail, subject, html, category: "billing:payment_confirmation", uid }, env);
      })();
      if (ctx?.waitUntil) {
        ctx.waitUntil(emailPromise);
      } else {
        emailPromise.catch(() => {});
      }
    }
  }

  if (eventType === "payment.failed") {
    // Log the failure, don't block
    console.warn("[Razorpay] Payment failed:", event.payload?.payment?.entity?.id);
  }

  return Response.json({ ok: true });
}
