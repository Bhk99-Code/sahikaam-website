import crypto from "crypto";
import { NextResponse } from "next/server";
import { findOrCreateUser, parseSingleBoxIdentity } from "@/lib/auth";
import { ownsProduct } from "@/lib/data";
import { one, run } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { isRazorpayConfigured } from "@/lib/env";
import { hit } from "@/lib/rateLimit";
import { rememberSource } from "@/lib/dash";
import { rememberBrowser } from "@/lib/meta";
import { BOOKS_SLUG, booksOffer, withoutBooksAd } from "@/lib/ghar/books";
import { reuse, startPayment } from "@/lib/ghar/payPage";
import { GHAR_PRICE, GHAR_SLUG, gharReady, reportPage } from "@/lib/ghar/server";

const no = (error: string, status: number, more = {}) => NextResponse.json({ error, ...more }, { status });

/**
 * Starts ONE payment for the report and the seven books. Same answer as /api/ghar/order, and the same status and report addresses work after it.
 * The books open in the library, which signs in by email, so the order belongs to the account of the email typed here. As in every guest
 * checkout, that email is not proven yet: the library link goes only to the email (lib/grant.ts), never back to this page.
 */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  if (!(await hit(`ghar-books:${ip}`.slice(0, 190), 120, 3_600_000))) return no("too many", 429);
  const b = await req.json().catch(() => ({} as any)), id = parseSingleBoxIdentity(b.email);
  if (!id) return no("email needed", 400);
  const lead = await one<{ id: string; mobile: string; name: string | null; answers: string }>("SELECT id, mobile, name, answers FROM house_leads WHERE id = ?", [String(b.lead ?? "")]);
  if (!lead) return no("estimate not found", 404);
  const name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || lead.name || ""; // optional, as in ../order
  if (!isRazorpayConfigured || !gharReady()) return no("payment not ready", 503);
  const offer = booksOffer();
  if (!offer) return no("no books", 409);
  const amount = GHAR_PRICE + offer.price;
  // The buyer saw a total. If it has gone up since the page was opened, show the new one before any money is asked. Never more is taken than what was seen.
  if (!(Number(b.total) >= amount)) return no("price", 409, { offer });

  if (await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE (l.id = ? OR l.parent_id = ?) AND o.status = 'paid' AND o.product_slug = ?", [lead.id, lead.id, GHAR_SLUG])) return no("already paid", 409);
  const user = await findOrCreateUser(id);
  if (await ownsProduct(user.id, BOOKS_SLUG)) return no("owned", 409);

  const lang = b.lang === "en" ? "en" : "hi", html = withoutBooksAd(reportPage(JSON.parse(lead.answers), name, lang)), now = Date.now();
  const reply = (rzpId: string, orderId: string, url?: string) => NextResponse.json({ orderId: rzpId, amount, id: orderId, token: downloadToken(orderId), ...(url ? { url } : {}) });

  // Pressing Pay again within 15 minutes goes back to the same unpaid order, if buyer and total are the same.
  const old = await one<{ id: string; lead_row: string; razorpay_order_id: string }>(
    "SELECT o.id, l.id AS lead_row, o.razorpay_order_id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.parent_id = ? AND o.user_id = ? AND o.addon_slug = ? AND o.amount = ? AND o.status = 'created' AND o.created_at > ? ORDER BY o.created_at DESC",
    [lead.id, user.id, BOOKS_SLUG, amount, now - 15 * 60_000]);
  const asPage = b.page === true, again = old ? await reuse(asPage, old.id, old.razorpay_order_id) : null;
  if (old && again !== null) {
    await run("UPDATE house_leads SET name = ?, lang = ?, report_html = ? WHERE id = ?", [name || null, lang, html, old.lead_row]);
    await rememberBrowser(req, old.id);
    return reply(old.razorpay_order_id, old.id, again);
  }
  // Each order keeps its own copy of the estimate, so the report-only order of the same estimate is never touched.
  const orderId = crypto.randomUUID();
  let rzp;
  try { rzp = await startPayment(asPage, amount, orderId, lead.mobile, name, { product: GHAR_SLUG, addon: BOOKS_SLUG, user_id: user.id }, true); }
  catch (e) { console.error(e); return no("payment gateway", 502); }
  await run("INSERT INTO house_leads (id, mobile, name, answers, low, high, lang, source, order_id, report_html, created_at, parent_id) SELECT ?, mobile, ?, answers, low, high, ?, 'with books', ?, ?, ?, id FROM house_leads WHERE id = ?",
    [crypto.randomUUID(), name || null, lang, orderId, html, now, lead.id]);
  await run("INSERT INTO orders (id, user_id, product_slug, addon_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?, 'created', ?)",
    [orderId, user.id, GHAR_SLUG, BOOKS_SLUG, amount, rzp.id, now]);
  await rememberBrowser(req, orderId);
  await rememberSource(req, orderId);
  return reply(rzp.id, orderId, rzp.url);
}
