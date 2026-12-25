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
  const b = await req.json().catch(() => ({} as any));
  const lead = await one<{ id: string; mobile: string; name: string | null; answers: string; order_id: string | null }>("SELECT id, mobile, name, answers, order_id FROM house_leads WHERE id = ?", [String(b.lead ?? "")]);
  if (!lead) return NextResponse.json({ error: "estimate not found" }, { status: 404 });
  const name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || lead.name || ""; // the name is optional: without it the report has no "made for" line
  if (!isRazorpayConfigured || !gharReady()) return NextResponse.json({ error: "payment not ready" }, { status: 503 });
  const user = await findOrCreatePhoneUser(lead.mobile, name || null), html = reportPage(JSON.parse(lead.answers), name, b.lang === "en" ? "en" : "hi"), now = Date.now();

  // Pressing Pay again within 15 minutes goes back to the same unpaid order; a paid one is never sold twice.
  const old = lead.order_id ? await one<{ id: string; razorpay_order_id: string; status: string; created_at: number; user_id: string; amount: number }>("SELECT id, razorpay_order_id, status, created_at, user_id, amount FROM orders WHERE id = ?", [lead.order_id]) : null;
  if (old?.status === "paid") return NextResponse.json({ error: "already paid" }, { status: 409 });
  const asPage = b.page === true, again = old?.status === "created" && old.user_id === user.id && Number(old.amount) === GHAR_PRICE && now - Number(old.created_at) < 15 * 60_000 ? await reuse(asPage, old.id, old.razorpay_order_id) : null;
  if (old && again !== null) {
    await run("UPDATE house_leads SET name = ?, report_html = ? WHERE id = ?", [name || null, html, lead.id]);
    await rememberBrowser(req, old.id);
    return reply(old.razorpay_order_id, old.id, again);
  }
  const orderId = crypto.randomUUID();
  let rzp;
  try { rzp = await startPayment(asPage, GHAR_PRICE, orderId, lead.mobile, name, { product: GHAR_SLUG, user_id: user.id }, b.long === true); }
  catch (e) { console.error(e); return NextResponse.json({ error: "payment gateway" }, { status: 502 }); }
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [orderId, user.id, GHAR_SLUG, GHAR_PRICE, rzp.id, now]);
  // An older unpaid order may still be paid from a bank page left open, so a copy of the lead with its report stays with it. The lead itself goes with the newest order.
  // One order belongs to one row, so the copy gets the older order only after the lead has let go of it.
  const copy = crypto.randomUUID();
  if (old) await run("INSERT INTO house_leads (id, mobile, name, answers, low, high, lang, source, report_html, created_at) SELECT ?, mobile, name, answers, low, high, lang, 'again', report_html, ? FROM house_leads WHERE id = ?", [copy, now, lead.id]);
  await run("UPDATE house_leads SET name = ?, order_id = ?, report_html = ? WHERE id = ?", [name || null, orderId, html, lead.id]);
  if (old) await run("UPDATE house_leads SET order_id = ? WHERE id = ?", [old.id, copy]);
  await rememberBrowser(req, orderId);
  await rememberSource(req, orderId);
  return reply(rzp.id, orderId, rzp.url);
}
