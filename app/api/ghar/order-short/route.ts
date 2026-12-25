import crypto from "crypto";
import { NextResponse } from "next/server";
import { findOrCreatePhoneUser } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { isRazorpayConfigured } from "@/lib/env";
import { hit } from "@/lib/rateLimit";
import { rememberSource } from "@/lib/dash";
import { rememberBrowser } from "@/lib/meta";
import { reuse, startPayment } from "@/lib/ghar/payPage";
import { GHAR_SLUG, gharReady, reportPage, SHORT_PRICE, SHORT_SLUG } from "@/lib/ghar/server";

const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Starts the payment for the short report (structure materials only). Same answer as /api/ghar/order, and the same status and report addresses
 * work after it. The order stands on a copy of the estimate with the estimate as its parent, so the full report can still be bought for it.
 */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  if (!(await hit(`ghar-short:${ip}`.slice(0, 190), 300, 3_600_000))) return no("too many", 429);
  const b = await req.json().catch(() => ({} as any));
  const lead = await one<{ id: string; mobile: string; name: string | null; answers: string }>("SELECT id, mobile, name, answers FROM house_leads WHERE id = ?", [String(b.lead ?? "")]);
  if (!lead) return no("estimate not found", 404);
  const name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || lead.name || ""; // optional, as in ../order
  if (!isRazorpayConfigured || !gharReady()) return no("payment not ready", 503);
  // Bought already, short or full (the full one holds everything of the short one): nothing is sold twice for one estimate.
  if (await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE (l.id = ? OR l.parent_id = ?) AND o.status = 'paid' AND o.product_slug IN (?, ?)", [lead.id, lead.id, GHAR_SLUG, SHORT_SLUG])) return no("already paid", 409);

  const lang = b.lang === "en" ? "en" : "hi", user = await findOrCreatePhoneUser(lead.mobile, name || null), html = reportPage(JSON.parse(lead.answers), name, lang, true), now = Date.now();
  const reply = (rzpId: string, id: string, url?: string) => NextResponse.json({ orderId: rzpId, amount: SHORT_PRICE, short: true, id, token: downloadToken(id), ...(url ? { url } : {}) });

  // Pressing Pay again within 15 minutes goes back to the same unpaid order.
  const old = await one<{ id: string; lead_row: string; razorpay_order_id: string }>(
    "SELECT o.id, l.id AS lead_row, o.razorpay_order_id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.parent_id = ? AND o.user_id = ? AND o.product_slug = ? AND o.amount = ? AND o.status = 'created' AND o.created_at > ? ORDER BY o.created_at DESC",
    [lead.id, user.id, SHORT_SLUG, SHORT_PRICE, now - 15 * 60_000]);
  const asPage = b.page === true, again = old ? await reuse(asPage, old.id, old.razorpay_order_id) : null;
  if (old && again !== null) {
    await run("UPDATE house_leads SET name = ?, lang = ?, report_html = ? WHERE id = ?", [name || null, lang, html, old.lead_row]);
    await rememberBrowser(req, old.id);
    return reply(old.razorpay_order_id, old.id, again);
  }
  const orderId = crypto.randomUUID();
  let rzp;
  try { rzp = await startPayment(asPage, SHORT_PRICE, orderId, lead.mobile, name, { product: SHORT_SLUG, user_id: user.id }, b.long === true); }
  catch (e) { console.error(e); return no("payment gateway", 502); }
  await run("INSERT INTO house_leads (id, mobile, name, answers, low, high, lang, source, order_id, report_html, created_at, parent_id) SELECT ?, mobile, ?, answers, low, high, ?, 'short', ?, ?, ?, id FROM house_leads WHERE id = ?",
    [crypto.randomUUID(), name || null, lang, orderId, html, now, lead.id]);
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)",
    [orderId, user.id, SHORT_SLUG, SHORT_PRICE, rzp.id, now]);
  await rememberBrowser(req, orderId);
  await rememberSource(req, orderId);
  return reply(rzp.id, orderId, rzp.url);
}
