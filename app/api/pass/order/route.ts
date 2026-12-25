import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { findOrCreateUser, normalizeEmail, normalizePhone, type User } from "@/lib/auth";
import { rememberSource } from "@/lib/dash";
import { findProduct, getUser } from "@/lib/data";
import { one, run } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { isRazorpayConfigured, SITE_URL } from "@/lib/env";
import { rememberBrowser } from "@/lib/meta";
import { neverUsed, rememberPerson, startMonthly, termsFor, YEAR_SLUG } from "@/lib/pass";
import { monthOn, passSettings } from "@/lib/passSettings";
import { langOf } from "@/lib/passWords";
import { hit } from "@/lib/rateLimit";
import { createPaymentLink, createRazorpayOrder, paymentLinkUrl } from "@/lib/razorpay";

const no = (error: string, status: number, more: object = {}) => NextResponse.json({ error, ...more }, { status });
const LINK_MS = 24 * 3600_000;

/**
 * The form of both passes: name, mobile, email -> the payment. `shown` is the amount the buyer was looking at. When it is no longer right
 * (the offer ended while the page was open, or this person has already had the first-month price) nothing is made:
 * the page gets the new terms, shows them, and the buyer presses again.
 * `page` = pay on Razorpay's own page, for browsers in which its window may not open (Facebook, Instagram).
 */
export async function POST(req: Request) {
  if (!passSettings().on) return no("off", 404);
  if (!isRazorpayConfigured) return no("pay", 503);
  const b = await req.json().catch(() => ({} as Record<string, unknown>));
  const me = await getUser(), plan = b.plan === "month" ? "month" : b.plan === "year" ? "year" : null, lang = langOf(b.lang), page = b.page === true;
  const name = String(b.name ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80), mobile = normalizePhone(b.mobile), email = me?.email ?? normalizeEmail(b.email);
  if (!plan) return no("pay", 400);
  if (plan === "month" && !monthOn() && !(await getAdmin())) return no("off", 404);
  if (name.length < 2) return no("name", 400);
  if (!mobile) return no("mobile", 400);
  if (!email) return no("email", 400);
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "x").trim();
  if (!(await hit(`pass-ip:${ip}`, 40, 3600_000)) || !(await hit(`pass-who:${email}`, 12, 3600_000))) return no("busy", 429);

  const known = me ?? (await one<User>("SELECT id, email, phone FROM users WHERE email = ?", [email]));
  const terms = await termsFor(known?.id ?? null, email, mobile);
  if ("block" in terms && (terms.block === "year" || plan === "month")) return no(terms.block === "year" ? "has_year" : "running", 409, { until: terms.until });

  const year = findProduct(YEAR_SLUG);
  if (plan === "year" && !year) return no("off", 404);
  const amount = plan === "year" ? year!.price : (terms as { first: number }).first;
  if (Number(b.shown) !== amount) return no("terms", 409, { amount, terms: plan === "month" ? terms : null });

  const user = me ?? known ?? (await findOrCreateUser({ kind: "email", value: email }));
  if (me && !me.email) return no("email", 400); // an account with a mobile only: the pass needs an email, added in Account
  const fresh = !me && (await neverUsed(user.id));
  let id: string, made = true, pay: Record<string, unknown>;
  try {
    if (plan === "month") {
      const s = await startMonthly(user.id, email, mobile, terms as Exclude<typeof terms, { block: string }>);
      id = s.orderId; made = s.made;
      if (page && !s.url) return no("pay", 502);
      pay = page ? { url: s.url } : { subscription_id: s.sub };
    } else {
      const now = Date.now();
      // A second press soon after the first gets the same order, but only to pay in the same way and at today's price.
      const again = await one<{ id: string; razorpay_order_id: string }>(
        `SELECT id, razorpay_order_id FROM orders WHERE user_id = ? AND product_slug = ? AND amount = ? AND coupon_code IS NULL AND status = 'created' AND created_at > ? AND razorpay_order_id ${page ? "LIKE" : "NOT LIKE"} 'plink%' ORDER BY created_at DESC LIMIT 1`,
        [user.id, YEAR_SLUG, amount, now - 15 * 60_000]);
      const url = again && page ? await paymentLinkUrl(again.razorpay_order_id).catch(() => null) : null;
      if (again && (!page || url)) { id = again.id; made = false; pay = page ? { url } : { order_id: again.razorpay_order_id, amount }; }
      else {
        id = crypto.randomUUID();
        const r = page
          ? await createPaymentLink(amount, id, mobile, name, now + LINK_MS, `${SITE_URL}/pass/back/${id}/${downloadToken(id)}`, "SahiKaam 1 year pass")
          : await createRazorpayOrder(amount, id, { product: YEAR_SLUG, user_id: user.id });
        await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [id, user.id, YEAR_SLUG, amount, r.id, now]);
        pay = "short_url" in r ? { url: r.short_url } : { order_id: r.id, amount };
      }
    }
  } catch (e: any) { console.error("pass order", e?.message); return no("pay", 502); }
  await rememberPerson(id, user.id, { name, mobile }, lang, fresh);
  await rememberBrowser(req, id);
  if (made) await rememberSource(req, id);
  return NextResponse.json({ id, token: downloadToken(id), amount, ...pay });
}
