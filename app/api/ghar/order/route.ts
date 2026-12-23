import crypto from "crypto";
import { NextResponse } from "next/server";
import { findOrCreateUser, parseSingleBoxIdentity } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { isRazorpayConfigured } from "@/lib/env";
import { createRazorpayOrder } from "@/lib/razorpay";
import { GHAR_PRICE, GHAR_SLUG, gharReady, reportPage } from "@/lib/ghar/server";

/** Starts the ₹499 payment for one saved estimate. The report is made and kept here, so a later rate change cannot alter what was sold. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({} as any)), name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60), id = parseSingleBoxIdentity(b.email);
  if (!name || !id) return NextResponse.json({ error: "name and email needed" }, { status: 400 });
  const lead = await one<{ id: string; answers: string; order_id: string | null }>("SELECT id, answers, order_id FROM house_leads WHERE id = ?", [String(b.lead ?? "")]);
  if (!lead) return NextResponse.json({ error: "estimate not found" }, { status: 404 });
  if (!isRazorpayConfigured || !gharReady()) return NextResponse.json({ error: "payment not ready" }, { status: 503 });
  const user = await findOrCreateUser(id), html = reportPage(JSON.parse(lead.answers), name, b.lang === "en" ? "en" : "hi"), now = Date.now();

  // Pressing Pay again within 15 minutes goes back to the same unpaid order; a paid one is never sold twice.
  const old = lead.order_id ? await one<{ razorpay_order_id: string; status: string; created_at: number; user_id: string }>("SELECT razorpay_order_id, status, created_at, user_id FROM orders WHERE id = ?", [lead.order_id]) : null;
  if (old?.status === "paid") return NextResponse.json({ error: "already paid" }, { status: 409 });
  if (old?.status === "created" && old.user_id === user.id && now - Number(old.created_at) < 15 * 60_000) {
    await run("UPDATE house_leads SET name = ?, report_html = ? WHERE id = ?", [name, html, lead.id]);
    return NextResponse.json({ orderId: old.razorpay_order_id, amount: GHAR_PRICE });
  }
  // An older unpaid order may still be paid from a bank page left open, so it keeps its own copy of the lead.
  let leadId = lead.id;
  if (old) {
    leadId = crypto.randomUUID();
    await run("INSERT INTO house_leads (id, mobile, answers, low, high, lang, source, created_at) SELECT ?, mobile, answers, low, high, lang, 'again', ? FROM house_leads WHERE id = ?", [leadId, now, lead.id]);
  }
  const orderId = crypto.randomUUID();
  let rzp;
  try { rzp = await createRazorpayOrder(GHAR_PRICE, orderId, { product: GHAR_SLUG, user_id: user.id }); }
  catch (e) { console.error(e); return NextResponse.json({ error: "payment gateway" }, { status: 502 }); }
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [orderId, user.id, GHAR_SLUG, GHAR_PRICE, rzp.id, now]);
  await run("UPDATE house_leads SET name = ?, email = ?, order_id = ?, report_html = ? WHERE id = ?", [name, user.email, orderId, html, leadId]);
  return NextResponse.json({ orderId: rzp.id, amount: GHAR_PRICE });
}
