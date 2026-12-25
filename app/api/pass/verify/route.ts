import { NextResponse } from "next/server";
import { signInBuyer } from "@/lib/auth";
import { getUser } from "@/lib/data";
import { one } from "@/lib/db";
import { validDownloadToken } from "@/lib/downloadToken";
import { markPaidAndGrant } from "@/lib/grant";
import { mayEnter, PASS_SLUG, settle } from "@/lib/pass";
import { verifyPaymentSignature, verifySubscriptionSignature } from "@/lib/razorpay";

/** Razorpay's window has closed with a payment. Its signature, for exactly this order, is the proof. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})), id = String(b.id ?? ""), pay = String(b.razorpay_payment_id ?? ""), sig = String(b.razorpay_signature ?? "");
  if (!validDownloadToken(id, String(b.token ?? ""))) return NextResponse.json({ error: "no" }, { status: 403 });
  const o = await one<{ product_slug: string; razorpay_order_id: string }>("SELECT product_slug, razorpay_order_id FROM orders WHERE id = ?", [id]);
  if (!o || !pay || !sig) return NextResponse.json({ error: "no" }, { status: 400 });
  const month = o.product_slug === PASS_SLUG;
  if (!(month ? verifySubscriptionSignature : verifyPaymentSignature)(o.razorpay_order_id, pay, sig)) return NextResponse.json({ error: "signature" }, { status: 400 });
  // The payment is proven. If Razorpay does not answer the look at the pass just now, it is open all the same; the clock looks again.
  if (month) await settle(o.razorpay_order_id, pay).catch((e) => console.error("pass verify", e?.message));
  else { const r = await markPaidAndGrant(o.razorpay_order_id, pay); if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 409 }); }
  if (!(await getUser())) { const who = await mayEnter(id); if (who) await signInBuyer(who); }
  return NextResponse.json({ ok: true });
}
