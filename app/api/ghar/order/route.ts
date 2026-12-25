import crypto from "crypto";
import { NextResponse } from "next/server";
import { findOrCreatePhoneUser } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { isRazorpayConfigured } from "@/lib/env";
import { downloadToken, validDownloadToken } from "@/lib/downloadToken";
import { hit } from "@/lib/rateLimit";
import { confirmGharOrder } from "@/lib/ghar/confirm";
import { rememberSource } from "@/lib/dash";
import { rememberBrowser } from "@/lib/meta";
import { reuse, startPayment } from "@/lib/ghar/payPage";
import { GHAR_PRICE, GHAR_SLUG, gharReady, reportPage, SHORT_SLUG } from "@/lib/ghar/server";

// The token opens nothing until the order is paid. The page keeps it before the payment window opens, so a reload cannot lose the report.
// url is there only when the page asked for Razorpay's own page (page: true, lib/ghar/payPage.ts).
const reply = (rzpId: string, id: string, url?: string) => NextResponse.json({ orderId: rzpId, amount: GHAR_PRICE, id, token: downloadToken(id), ...(url ? { url } : {}) });

/** Is this order paid, and for what? The page asks after a reload, or when the payment window closed without a word. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = q.get("id") ?? "";
  if (!validDownloadToken(id, q.get("t") ?? "")) return NextResponse.json({ error: "This link is not valid." }, { status: 403 });
  if (!(await hit(`ghar-ask:${id}`, 60, 3_600_000))) return NextResponse.json({ error: "too many" }, { status: 429 });
  const paid = await confirmGharOrder(id), o = await one<{ amount: number; product_slug: string }>("SELECT amount, product_slug FROM orders WHERE id = ?", [id]);
  return NextResponse.json({ paid, ...(o ? { amount: Number(o.amount), short: o.product_slug === SHORT_SLUG } : {}) }, { headers: { "Cache-Control": "no-store" } });
}

/** Starts the payment of the full report for one saved estimate. The report is made and kept here, so a later rate change cannot alter what was sold. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({} as any)), name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!name) return NextResponse.json({ error: "name needed" }, { status: 400 });
  const lead = await one<{ id: string; mobile: string; answers: string; order_id: string | null }>("SELECT id, mobile, answers, order_id FROM house_leads WHERE id = ?", [String(b.lead ?? "")]);
  if (!lead) return NextResponse.json({ error: "estimate not found" }, { status: 404 });
  if (!isRazorpayConfigured || !gharReady()) return NextResponse.json({ error: "payment not ready" }, { status: 503 });
  const user = await findOrCreatePhoneUser(lead.mobile, name), html = reportPage(JSON.parse(lead.answers), name, b.lang === "en" ? "en" : "hi"), now = Date.now();

  // Pressing Pay again within 15 minutes goes back to the same unpaid order; a paid one is never sold twice.
  const old = lead.order_id ? await one<{ id: string; razorpay_order_id: string; status: string; created_at: number; user_id: string; amount: number }>("SELECT id, razorpay_order_id, status, created_at, user_id, amount FROM orders WHERE id = ?", [lead.order_id]) : null;
  if (old?.status === "paid") return NextResponse.json({ error: "already paid" }, { status: 409 });
  const asPage = b.page === true, again = old?.status === "created" && old.user_id === user.id && Number(old.amount) === GHAR_PRICE && now - Number(old.created_at) < 15 * 60_000 ? await reuse(asPage, old.id, old.razorpay_order_id) : null;
  if (old && again !== null) {
    await run("UPDATE house_leads SET name = ?, report_html = ? WHERE id = ?", [name, html, lead.id]);
    await rememberBrowser(req, old.id);
    return reply(old.razorpay_order_id, old.id, again);
  }
  // An older unpaid order may still be paid from a bank page left open, so it keeps its own copy of the lead.
  let leadId = lead.id;
  if (old) {
    leadId = crypto.randomUUID();
    await run("INSERT INTO house_leads (id, mobile, answers, low, high, lang, source, created_at) SELECT ?, mobile, answers, low, high, lang, 'again', ? FROM house_leads WHERE id = ?", [leadId, now, lead.id]);
  }
  const orderId = crypto.randomUUID();
  let rzp;
  try { rzp = await startPayment(asPage, GHAR_PRICE, orderId, lead.mobile, name, { product: GHAR_SLUG, user_id: user.id }, b.long === true); }
  catch (e) { console.error(e); return NextResponse.json({ error: "payment gateway" }, { status: 502 }); }
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [orderId, user.id, GHAR_SLUG, GHAR_PRICE, rzp.id, now]);
  await run("UPDATE house_leads SET name = ?, order_id = ?, report_html = ? WHERE id = ?", [name, orderId, html, leadId]);
  await rememberBrowser(req, orderId);
  await rememberSource(req, orderId);
  return reply(rzp.id, orderId, rzp.url);
}
