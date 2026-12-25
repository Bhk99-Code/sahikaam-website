import "server-only";
import crypto from "crypto";

const API = "https://api.razorpay.com/v1";

function authHeader() {
  const id = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!;
  const secret = process.env.RAZORPAY_KEY_SECRET!;
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

export async function createRazorpayOrder(amountRupees: number, receipt: string, notes: Record<string, string>) {
  const res = await fetch(`${API}/orders`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountRupees * 100, currency: "INR", receipt, notes }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Razorpay order failed: " + (await res.text()));
  return (await res.json()) as { id: string; amount: number; currency: string };
}

/** A payment link, for a sale inside a WhatsApp chat. Its id ("plink_…") stands in orders.razorpay_order_id. Razorpay itself writes to nobody. */
export async function createPaymentLink(amountRupees: number, orderId: string, contact: string, name: string | null, expiresAt: number, backTo: string, description: string) {
  const res = await fetch(`${API}/payment_links`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountRupees * 100, currency: "INR", accept_partial: false, description, reference_id: orderId, expire_by: Math.floor(expiresAt / 1000),
      customer: { ...(name ? { name } : {}), contact }, notify: { sms: false, email: false }, reminder_enable: false, callback_url: backTo, callback_method: "get" }),
    cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error("Razorpay payment link failed: " + res.status);
  return (await res.json()) as { id: string; short_url: string };
}

/** The address of a payment link that can still be paid, else null. */
export async function paymentLinkUrl(id: string): Promise<string | null> {
  const res = await fetch(`${API}/payment_links/${encodeURIComponent(id)}`, { headers: { Authorization: authHeader() }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("Razorpay payment link failed: " + res.status);
  const l = await res.json();
  return l.status === "created" && typeof l.short_url === "string" ? l.short_url : null;
}

/** The captured payment of an order, asked from Razorpay itself. For a buyer whose page closed before it could confirm the payment. */
export async function capturedPayment(razorpayOrderId: string): Promise<{ id: string; amount: number } | null> {
  if (razorpayOrderId.startsWith("plink_")) {
    const res = await fetch(`${API}/payment_links/${encodeURIComponent(razorpayOrderId)}`, { headers: { Authorization: authHeader() }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("Razorpay payment link failed: " + res.status);
    const l = await res.json(), list = (Array.isArray(l.payments) ? l.payments : l.payments ? [l.payments] : []) as { payment_id: string; status: string; amount: number }[];
    const p = l.status === "paid" && l.currency === "INR" ? list.find((x) => x.status === "captured") : null;
    return p ? { id: p.payment_id, amount: Number(p.amount) } : null;
  }
  const res = await fetch(`${API}/orders/${encodeURIComponent(razorpayOrderId)}/payments`, { headers: { Authorization: authHeader() }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("Razorpay payments failed: " + res.status);
  const { items } = (await res.json()) as { items?: { id: string; status: string; amount: number; currency: string }[] };
  return items?.find((p) => p.status === "captured" && p.currency === "INR") ?? null;
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret) */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw_body, webhook_secret) */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest("hex");
  return safeEqual(expected, signature);
}
