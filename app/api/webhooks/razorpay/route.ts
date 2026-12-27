import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { markPaidAndGrant } from "@/lib/grant";
import { settlePages } from "@/lib/ghar/payPage";
import { lookNow } from "@/lib/ghar/waSale";
import { lookForPayment, settle } from "@/lib/pass";

/**
 * Razorpay Dashboard > Webhooks > Add:
 *   URL:    https://sahikaam.com/api/webhooks/razorpay
 *   Secret: same as RAZORPAY_WEBHOOK_SECRET
 *   Events: payment.captured, order.paid, and for the monthly pass every "subscription." event
 * Backup path — gives access even if the buyer closed the tab before the
 * browser could confirm the payment.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") || "";
  if (!process.env.RAZORPAY_WEBHOOK_SECRET || !verifyWebhookSignature(raw, sig)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  const event = JSON.parse(raw);
  // The monthly pass. The notice only says which one to look at; without an answer from Razorpay this one is refused, so that it comes again.
  const pass = String(event.event ?? "").startsWith("subscription.") ? event.payload?.subscription?.entity?.id : null;
  if (typeof pass === "string") {
    try { await settle(pass); } catch (e: any) { console.error("pass notice", e?.message); return NextResponse.json({ error: "try again" }, { status: 503 }); }
  }
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const payment = event.payload?.payment?.entity;
    const orderId = payment?.order_id || event.payload?.order?.entity?.id;
    if (orderId && payment?.currency === "INR") {
      const r = await markPaidAndGrant(orderId, payment.id ?? null, Number(payment.amount));
      // A payment link (from a WhatsApp chat, or a payment on Razorpay's own page) comes with an order number we never saw: ask Razorpay about the open links.
      if (!r.ok && r.reason === "order not found") { lookNow(); void settlePages().catch(() => console.error("payment pages")); void lookForPayment().catch(() => console.error("pass payment")); }
    }
  }
  return NextResponse.json({ ok: true });
}
