import "server-only";
import crypto from "crypto";
import { all, one, run } from "./db";
import { findProduct } from "./data";
import { ADMIN_EMAILS, isRazorpayConfigured, SITE_URL } from "./env";
import { downloadToken } from "./downloadToken";
import { monthOn, passSettings, yearPrice } from "./passSettings";
import { mailFailed, mailReminder, mailStopped, mailTrouble, mailWelcome } from "./passMail";
import { purchaseToMeta } from "./meta";
import { cancelSubscription, capturedPayment, createPlan, createSubscription, getSubscription, subscriptionInvoices, type RzpInvoice } from "./razorpay";

/**
 * The monthly pass: every ebook, read on the site only, paid by autopay (Razorpay Subscriptions).
 *
 * - The first month is paid at sign-up. The same approval lets Razorpay take the monthly price from the day a month later on.
 * - It opens books but never puts them in `purchases`. So a book bought for good is never touched, and bonus downloads stay with those who bought.
 * - Razorpay's notices are only a hint to look: settle() asks Razorpay for the pass and its bills and works everything out from there.
 *   Notices that come twice, late or in the wrong order therefore change nothing.
 * - The yearly pass is the product "all-access" (one payment, no autopay); only its form (pass_orders) is shared.
 */
export const PASS_SLUG = "monthly-pass", YEAR_SLUG = "all-access", PASS_TITLE = "Monthly Pass — all ebooks";
export const WA_LINE = "pass-2"; // the wording on the form when it speaks of WhatsApp (lib/passWords.ts: EN.waLine). New wording = new number. "" = it spoke of email only: never message.
const DAY = 86_400_000, HOUR = 3_600_000, IST = 330 * 60_000;
/** A debit can come a day or more after its date (24-hour notice, up to three more tries). Books stay open for this long meanwhile. */
const GRACE = 5 * DAY;
const MONTHS = 120; // Razorpay wants a number of months: ten years
const LIVE = "('live','pending','paused')";

export type Sub = {
  id: string; user_id: string; rzp_sub: string; pay_url: string | null; state: string; first_amount: number; monthly: number; start_at: number; paid_until: number | null;
  email_key: string; mobile: string; first_paid_at: number | null; stop_at: number | null; stopped_by: string | null; cut_ok: number; trouble_at: number | null;
  reminded_for: number | null; looked_at: number | null; flag: string | null; created_at: number;
};
const N = (v: unknown) => (v == null ? null : Number(v));
const fix = (r: Sub): Sub => ({ ...r, first_amount: Number(r.first_amount), monthly: Number(r.monthly), start_at: Number(r.start_at), paid_until: N(r.paid_until), first_paid_at: N(r.first_paid_at), stop_at: N(r.stop_at),
  cut_ok: Number(r.cut_ok), trouble_at: N(r.trouble_at), reminded_for: N(r.reminded_for), looked_at: N(r.looked_at), created_at: Number(r.created_at) });

/** The same day n months on, by the Indian calendar (31 Jan + 1 = 28 Feb), at the same hour. */
export function addMonths(t: number, n: number) {
  const d = new Date(t + IST), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime() - IST;
}
/** One person, one first-month price: dots and +words in a Gmail address do not make a new person. */
export function emailKey(email: string) {
  const [name, host] = email.trim().toLowerCase().split("@"), gmail = host === "gmail.com" || host === "googlemail.com";
  return gmail ? `${name.split("+")[0].replace(/\./g, "")}@gmail.com` : `${name.split("+")[0]}@${host}`;
}

// ---- who may read what

/** The books of the passes: the same list for both. */
export const passBooks = () => findProduct(YEAR_SLUG)?.bundle_items ?? [];

/** Until when this pass opens the books. */
export function openUntil(s: Sub): number {
  if (!s.paid_until || s.state === "double") return 0;
  return (s.state === "live" || s.state === "pending") && !s.stop_at ? s.paid_until + GRACE : s.paid_until;
}
/** The buyer's pass to speak of: the one that is open longest, else the latest that was paid. */
export async function passOf(userId: string): Promise<(Sub & { open: boolean }) | null> {
  const rows = (await all<Sub>("SELECT * FROM pass_subs WHERE user_id = ? AND first_paid_at IS NOT NULL AND state <> 'double' ORDER BY created_at DESC", [userId])).map(fix);
  if (!rows.length) return null;
  const s = rows.reduce((a, b) => (openUntil(b) > openUntil(a) ? b : a));
  return { ...s, open: openUntil(s) > Date.now() };
}
export const monthlyOpen = async (userId: string) => Boolean((await passOf(userId))?.open);
export const passReads = async (userId: string, slug: string) => passBooks().includes(slug) && (await monthlyOpen(userId));

/** What stands on every page a pass holder reads: the mobile number given with the pass. Null for everyone else (their email stands there, as before). */
export async function passMark(userId: string): Promise<string | null> {
  const r = await one<{ mobile: string }>("SELECT p.mobile FROM pass_orders p JOIN orders o ON o.id = p.order_id WHERE p.user_id = ? AND o.status = 'paid' ORDER BY p.created_at DESC LIMIT 1", [userId]);
  return r ? r.mobile.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2") : null;
}

export async function passPage(userId: string, slug: string) {
  return Number((await one<{ page: number }>("SELECT page FROM pass_pages WHERE user_id = ? AND product_slug = ?", [userId, slug]))?.page ?? 0);
}
export const passPages = async (userId: string) => new Map((await all<{ product_slug: string; page: number }>("SELECT product_slug, page FROM pass_pages WHERE user_id = ? ORDER BY at DESC", [userId])).map((r) => [r.product_slug, Number(r.page)]));
export async function savePassPage(userId: string, slug: string, page: number) {
  await run("REPLACE INTO pass_pages (user_id, product_slug, page, at) VALUES (?, ?, ?, ?)", [userId, slug, page, Date.now()]);
}

// ---- the terms and the sign-up

/** The rules of the monthly pass stay on the terms, refund and help pages while it is sold, and afterwards for those who have one. */
export const monthRules = async () => monthOn() || Boolean(await one("SELECT id FROM pass_subs WHERE first_paid_at IS NOT NULL LIMIT 1").catch(() => null));

export type Terms = { first: number; monthly: number; next: number; back: boolean; until: number | null };
/** What this person pays now, and from when on the monthly price. The first-month price is once per person: account, email or mobile. */
export async function termsFor(userId: string | null, email: string, mobile: string): Promise<Terms | { block: "running" | "year"; until: number | null }> {
  const { first, monthly } = passSettings(), now = Date.now();
  const mine = userId ? await passOf(userId) : null;
  if (mine && ["live", "pending", "paused"].includes(mine.state) && !mine.stop_at) return { block: "running", until: mine.paid_until };
  const year = userId ? await one<{ expires_at: number | null }>("SELECT expires_at FROM purchases WHERE user_id = ? AND product_slug = ? AND (expires_at IS NULL OR expires_at > ?)", [userId, YEAR_SLUG, now]) : null;
  if (year) return { block: "year", until: N(year.expires_at) };
  const had = await one("SELECT id FROM pass_subs WHERE first_paid_at IS NOT NULL AND (user_id = ? OR email_key = ? OR mobile = ?) LIMIT 1", [userId ?? "", emailKey(email), mobile]);
  const left = mine?.paid_until && mine.paid_until > now ? mine.paid_until : null; // stopped, but the paid month still runs: the new one begins after it
  return { first: had ? monthly : first, monthly, next: addMonths(left ?? now, 1), back: Boolean(had), until: left };
}

async function planId(rupees: number) {
  const k = `${process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID}:${rupees}`;
  const have = await one<{ plan_id: string }>("SELECT plan_id FROM pass_plans WHERE k = ?", [k]);
  if (have) return have.plan_id;
  const p = await createPlan(rupees, "SahiKaam monthly pass");
  await run("REPLACE INTO pass_plans (k, plan_id) VALUES (?, ?)", [k, p.id]);
  return p.id;
}

/** Makes the autopay request at Razorpay. A second press within a quarter of an hour gets the same one. */
export async function startMonthly(userId: string, email: string, mobile: string, t: Terms): Promise<{ orderId: string; sub: string; url: string | null; made: boolean }> {
  const now = Date.now();
  const again = await one<Sub>("SELECT * FROM pass_subs WHERE user_id = ? AND state = 'new' AND first_amount = ? AND monthly = ? AND mobile = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1", [userId, t.first, t.monthly, mobile, now - 15 * 60_000]);
  if (again) return { orderId: again.id, sub: again.rzp_sub, url: again.pay_url, made: false };
  const id = crypto.randomUUID();
  const s = await createSubscription(await planId(t.monthly), t.first, t.back ? "Monthly pass" : "Monthly pass, first month", t.next, MONTHS, { product: PASS_SLUG, order_id: id });
  // orders.id = pass_subs.id: the first payment. Every later debit becomes an order of its own in settle().
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [id, userId, PASS_SLUG, t.first, s.id, now]);
  await run("INSERT INTO pass_subs (id, user_id, rzp_sub, pay_url, state, first_amount, monthly, start_at, email_key, mobile, created_at) VALUES (?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?)",
    [id, userId, s.id, s.short_url?.startsWith("https://") ? s.short_url.slice(0, 191) : null, t.first, t.monthly, t.next, emailKey(email), mobile, now]);
  return { orderId: id, sub: s.id, url: s.short_url ?? null, made: true };
}

// ---- what Razorpay says

const busy = new Map<string, Promise<unknown>>();
/** Brings one pass up to date with Razorpay. `paidWith` = a payment whose signature was just checked: Razorpay's own lists may be some seconds behind it. */
export function settle(rzpSub: string, paidWith?: string): Promise<Sub | null> {
  const next = (busy.get(rzpSub) ?? Promise.resolve()).catch(() => {}).then(() => settleNow(rzpSub, paidWith));
  const kept = next.finally(() => { if (busy.get(rzpSub) === kept) busy.delete(rzpSub); });
  busy.set(rzpSub, kept); kept.catch(() => {});
  return next;
}

const isMonth = (i: RzpInvoice) => (i.line_items ?? []).some((l) => l.type === "plan");

async function settleNow(rzpSub: string, paidWith?: string): Promise<Sub | null> {
  const load = async () => { const r = await one<Sub>("SELECT * FROM pass_subs WHERE rzp_sub = ?", [rzpSub]); return r && fix(r); };
  let s = await load();
  if (!s) return null;
  if (paidWith) { await firstPaid(s, paidWith); s = (await load())!; }
  const [r, bills] = await Promise.all([getSubscription(rzpSub), subscriptionInvoices(rzpSub)]);
  await run("UPDATE pass_subs SET looked_at = ? WHERE id = ?", [Date.now(), s.id]);
  const paid = bills.filter((b) => b.status === "paid" && b.payment_id && b.currency === "INR");

  // 1. the money
  const first = paid.find((b) => !isMonth(b));
  if (!s.first_paid_at && (first || ["authenticated", "active", "pending", "halted"].includes(r.status))) { await firstPaid(s, first?.payment_id ?? null); s = (await load())!; }
  if (!s.first_paid_at) {
    if (["cancelled", "expired"].includes(r.status)) await run("UPDATE pass_subs SET state = 'expired', cut_ok = 1 WHERE id = ? AND state = 'new'", [s.id]);
    return load();
  }
  const months = paid.filter(isMonth).sort((a, b) => Number(a.paid_at) - Number(b.paid_at));
  for (const b of months) await laterPaid(s, b);
  if (months.length) {
    const until = Math.max(s.paid_until ?? 0, addMonths(s.start_at, months.length), ...months.map((b) => Number(b.billing_end ?? 0) * 1000));
    if (until !== s.paid_until) await run("UPDATE pass_subs SET paid_until = ? WHERE id = ?", [until, s.id]);
  }

  // 2. the state. Once it has ended it never comes back to life: a returning buyer gets a new one.
  if (s.state === "double" || s.stop_at || ["failed", "done"].includes(s.state)) {
    if (!s.cut_ok) await cut(s, r.status);
    return load();
  }
  const set = (state: string, more = "", args: unknown[] = []) => run(`UPDATE pass_subs SET state = ?${more} WHERE id = ? AND stop_at IS NULL AND state <> ?`, [state, ...args, s!.id, state]).then((x) => x.changes > 0);
  const fresh = (await load())!;
  if (r.status === "authenticated" || r.status === "active") await set("live", ", trouble_at = NULL");
  else if (r.status === "paused") await set("paused");
  else if (r.status === "pending") { if (await set("pending", ", trouble_at = ?", [Date.now()])) mailTrouble(fresh); }
  else if (r.status === "halted") {
    // Razorpay has given up. Its subscription would go on making bills, so it is ended too.
    if (await set("failed", ", trouble_at = ?", [Date.now()])) { mailFailed(fresh); await cut(fresh, r.status); }
  } else if (r.status === "cancelled") {
    // Not stopped here: the buyer ended it in the UPI app, or the owner did in Razorpay.
    if (await set("stopped", ", stop_at = ?, stopped_by = 'bank', cut_ok = 1", [r.ended_at ? r.ended_at * 1000 : Date.now()])) mailStopped((await load())!);
  } else if (r.status === "completed") await set("done", ", cut_ok = 1");
  return load();
}

/** The sign-up payment is in: the books open. Only the call that really changes the order sends anything. */
async function firstPaid(s: Sub, paymentId: string | null) {
  const now = Date.now();
  if (paymentId) await run("UPDATE orders SET razorpay_payment_id = ? WHERE id = ? AND razorpay_payment_id IS NULL", [paymentId, s.id]);
  const other = await one<{ id: string }>(`SELECT id FROM pass_subs WHERE user_id = ? AND id <> ? AND first_paid_at IS NOT NULL AND stop_at IS NULL AND state IN ${LIVE}`, [s.user_id, s.id]);
  const mine = await run("UPDATE pass_subs SET first_paid_at = ?, paid_until = ?, state = ?, flag = ? WHERE id = ? AND first_paid_at IS NULL", [now, s.start_at, other ? "double" : "live", other ? "double" : null, s.id]);
  if (!mine.changes) return;
  await run("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status <> 'paid'", [now, s.id]);
  await keepPerson(s.id);
  // Two passes paid by the same person (two open tabs): the second autopay ends at once, and the owner sees that its money goes back.
  if (other) { await cut({ ...s, state: "double" }, "").catch(() => {}); return; }
  purchaseToMeta({ id: s.id, user_id: s.user_id, product_slug: PASS_SLUG, amount: s.first_amount });
  mailWelcome({ ...s, paid_until: s.start_at });
}

/** One monthly debit = one paid order, so that it stands in the admin's orders and in the owner's dashboard. The bill's order number is unique: it is written once. */
async function laterPaid(s: Sub, b: RzpInvoice) {
  const key = b.order_id ?? b.payment_id!;
  if (await one("SELECT id FROM orders WHERE razorpay_order_id = ?", [key])) return;
  const at = b.paid_at ? b.paid_at * 1000 : Date.now();
  try { await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, razorpay_payment_id, status, created_at, paid_at) VALUES (?, ?, ?, ?, NULL, ?, ?, 'paid', ?, ?)", [crypto.randomUUID(), s.user_id, PASS_SLUG, Math.round(b.amount / 100), key, b.payment_id, at, at]); }
  catch { return; } // the same notice in the same moment
  // Taken although the buyer had already stopped (the debit was on its way): the owner decides on the refund.
  if (s.stop_at && at > s.stop_at) await run("UPDATE pass_subs SET flag = 'after_stop' WHERE id = ?", [s.id]);
}

/** Ends the autopay at Razorpay. If that fails now, the clock below tries again until it is done. */
async function cut(s: Sub, status: string) {
  if (!["cancelled", "completed", "expired"].includes(status)) await cancelSubscription(s.rzp_sub);
  await run("UPDATE pass_subs SET cut_ok = 1 WHERE id = ?", [s.id]);
}

/** The buyer's stop button. No more debits; the paid month stays open. `sure` = Razorpay has confirmed it already. */
export async function stopMonthly(userId: string, by: "buyer" | "year" | "admin"): Promise<{ until: number | null; sure: boolean } | null> {
  const rows = (await all<Sub>(`SELECT * FROM pass_subs WHERE user_id = ? AND stop_at IS NULL AND state IN ${LIVE}`, [userId])).map(fix);
  if (!rows.length) return null;
  let sure = true;
  for (const s of rows) {
    if (!(await run("UPDATE pass_subs SET stop_at = ?, stopped_by = ?, state = 'stopped' WHERE id = ? AND stop_at IS NULL", [Date.now(), by, s.id])).changes) continue;
    try { await cut(s, ""); } catch (e: any) { sure = false; console.error("pass: autopay not ended yet, will be tried again:", e?.message); }
    if (sure) mailStopped({ ...s, stopped_by: by });
  }
  return { until: rows[0].paid_until, sure };
}

// ---- the form's order: person, sign-in after payment

export type Person = { name: string; mobile: string };
/** Nobody has ever used this account: no password, nothing paid, nobody signed in, no book given by hand. */
export async function neverUsed(userId: string, exceptOrder = "") {
  const u = await one<{ email: string | null; password_hash: string | null }>("SELECT email, password_hash FROM users WHERE id = ?", [userId]);
  if (!u || u.password_hash || !u.email || ADMIN_EMAILS.includes(u.email)) return false;
  return !(await one("SELECT id FROM orders WHERE user_id = ? AND status = 'paid' AND id <> ? LIMIT 1", [userId, exceptOrder]))
    && !(await one("SELECT user_id FROM sessions WHERE user_id = ? LIMIT 1", [userId]))
    && !(await one("SELECT user_id FROM purchases WHERE user_id = ? AND (order_id IS NULL OR order_id <> ?) LIMIT 1", [userId, exceptOrder]));
}
export async function rememberPerson(orderId: string, userId: string, p: Person, lang: string, fresh: boolean) {
  await run("REPLACE INTO pass_orders (order_id, user_id, name, mobile, wa_line, fresh, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [orderId, userId, p.name, p.mobile, passSettings().wa ? WA_LINE : "", fresh ? 1 : 0, lang, Date.now()]);
}
/** Name and number go to the profile once paid, and only into empty fields: whoever types an email here has not proved that it is theirs. */
export async function keepPerson(orderId: string) {
  const p = await one<{ user_id: string; name: string; mobile: string }>("SELECT user_id, name, mobile FROM pass_orders WHERE order_id = ?", [orderId]);
  if (p) await run("UPDATE users SET name = COALESCE(NULLIF(name, ''), ?), whatsapp = COALESCE(NULLIF(whatsapp, ''), ?) WHERE id = ?", [p.name, p.mobile, p.user_id]);
}

/**
 * Right after paying, the books open in the same browser, without waiting for the mail. Only for an account that had never been used before this order,
 * once, and within two hours: an email that already has an account gets its sign-in link by mail instead. Returns the account to sign in.
 */
export async function mayEnter(orderId: string): Promise<string | null> {
  const o = await one<{ user_id: string; paid_at: number | null }>("SELECT o.user_id, o.paid_at FROM orders o JOIN pass_orders p ON p.order_id = o.id WHERE o.id = ? AND o.status = 'paid' AND p.fresh = 1 AND p.signed_at IS NULL", [orderId]);
  if (!o?.paid_at || Date.now() - Number(o.paid_at) > 2 * HOUR || !(await neverUsed(o.user_id, orderId))) return null;
  return (await run("UPDATE pass_orders SET signed_at = ? WHERE order_id = ? AND signed_at IS NULL", [Date.now(), orderId])).changes ? o.user_id : null;
}

/** Is this order paid? If not yet known, asks Razorpay (a buyer coming back from Razorpay's own page). */
export async function checkOrder(orderId: string): Promise<boolean> {
  const o = await one<{ status: string; product_slug: string; razorpay_order_id: string | null }>("SELECT status, product_slug, razorpay_order_id FROM orders WHERE id = ?", [orderId]);
  if (!o) return false;
  if (o.status === "paid") return true;
  if (!o.razorpay_order_id) return false;
  if (o.product_slug === PASS_SLUG) return Boolean((await settle(o.razorpay_order_id))?.first_paid_at);
  if (o.product_slug !== YEAR_SLUG) return false;
  const p = await capturedPayment(o.razorpay_order_id);
  if (!p) return false;
  const { markPaidAndGrant } = await import("./grant");
  return (await markPaidAndGrant(o.razorpay_order_id, p.id, p.amount)).ok;
}
export const donePath = (orderId: string) => `/pass/done/${orderId}/${downloadToken(orderId)}`;
export const doneUrl = (orderId: string) => SITE_URL + donePath(orderId);

// ---- the clock: what no notice brought

const PER_ROUND = 20;
/** Every five minutes. Everything here can be missed or done twice without harm. */
export async function passTick(now = Date.now()) {
  const g = globalThis as any;
  if (g.__passBusy) return; g.__passBusy = true;
  const each = async (rows: Sub[], f: (s: Sub) => Promise<unknown>) => { for (const r of rows) await f(fix(r)).catch((e) => console.error("pass tick", e?.message)); };
  try {
    // an end of the autopay that Razorpay has not confirmed yet
    await each(await all<Sub>("SELECT * FROM pass_subs WHERE cut_ok = 0 AND first_paid_at IS NOT NULL AND (stop_at IS NOT NULL OR state IN ('failed','double')) LIMIT ?", [PER_ROUND]), async (s) => { await cut(s, ""); if (s.stop_at) mailStopped(s); });
    // paid, but nobody told us: a closed page. Looked at often in the first hour, then once an hour; after a day it is over.
    await each(await all<Sub>("SELECT * FROM pass_subs WHERE state = 'new' AND (looked_at IS NULL OR looked_at < CASE WHEN created_at > ? THEN ? ELSE ? END) AND created_at < ? ORDER BY created_at DESC LIMIT ?",
      [now - HOUR, now - 4 * 60_000, now - HOUR, now - 3 * 60_000, PER_ROUND]), async (s) => {
      const r = await settle(s.rzp_sub);
      if (r?.state === "new" && now - s.created_at > 25 * HOUR) { await cancelSubscription(s.rzp_sub); await run("UPDATE pass_subs SET state = 'expired', cut_ok = 1 WHERE id = ? AND state = 'new'", [s.id]); }
    });
    await settleYearPages(now);
    // the date of a debit has come: has it been paid?
    await each(await all<Sub>("SELECT * FROM pass_subs WHERE state IN ('live','pending','paused') AND stop_at IS NULL AND paid_until < ? AND (looked_at IS NULL OR looked_at < ?) ORDER BY paid_until LIMIT ?", [now, now - HOUR, PER_ROUND]), (s) => settle(s.rzp_sub));
    // three days before a debit, by day
    const hour = new Date(now + IST).getUTCHours();
    if (hour >= 9 && hour < 20) await each(await all<Sub>("SELECT * FROM pass_subs WHERE state = 'live' AND stop_at IS NULL AND paid_until > ? AND paid_until < ? AND (reminded_for IS NULL OR reminded_for <> paid_until) LIMIT ?", [now + DAY, now + 3 * DAY, PER_ROUND]), async (s) => {
      if ((await run("UPDATE pass_subs SET reminded_for = ? WHERE id = ? AND (reminded_for IS NULL OR reminded_for <> ?)", [s.paid_until, s.id, s.paid_until])).changes) mailReminder(s);
    });
  } catch (e: any) { console.error("pass tick", e?.message); } finally { g.__passBusy = false; }
}

/** Yearly passes paid on Razorpay's own page (Facebook's and Instagram's browsers) whose buyer never came back to ours. */
async function settleYearPages(now = Date.now()) {
  const rows = await all<{ id: string }>("SELECT o.id FROM orders o JOIN pass_orders p ON p.order_id = o.id WHERE o.status = 'created' AND o.product_slug = ? AND o.razorpay_order_id LIKE 'plink%' AND o.created_at > ? ORDER BY o.created_at DESC LIMIT ?", [YEAR_SLUG, now - 25 * HOUR, PER_ROUND]);
  for (const o of rows) await checkOrder(o.id).catch((e) => console.error("pass page", e?.message));
}

/** Razorpay told of a payment with an order number we do not know. It may be the first payment or a debit of a pass. */
export async function lookForPayment() {
  const now = Date.now();
  const rows = await all<Sub>("SELECT * FROM pass_subs WHERE (state = 'new' AND created_at > ?) OR (state IN ('live','pending') AND paid_until < ?) ORDER BY created_at DESC LIMIT ?", [now - 2 * HOUR, now + 2 * DAY, PER_ROUND]);
  for (const s of rows) await settle(s.rzp_sub).catch((e) => console.error("pass look", e?.message));
  await settleYearPages(now);
}

/** One clock for the whole server, started by the first page that is opened. It hangs on globalThis because Next may load this file more than once. */
export function startPassClock() {
  const g = globalThis as any;
  if (g.__passClock || !isRazorpayConfigured) return;
  g.__passClock = setInterval(() => void passTick(), 5 * 60_000); g.__passClock.unref?.();
}

// ---- for the owner

export type PassRow = Sub & { email: string | null; name: string | null; got: number; payments: number };
export async function listPasses(): Promise<PassRow[]> {
  const rows = await all<PassRow>(`SELECT s.*, u.email, COALESCE(p.name, u.name) AS name,
      (SELECT COALESCE(SUM(o.amount), 0) FROM orders o WHERE o.user_id = s.user_id AND o.product_slug = '${PASS_SLUG}' AND o.status = 'paid') AS got,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = s.user_id AND o.product_slug = '${PASS_SLUG}' AND o.status = 'paid') AS payments
    FROM pass_subs s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN pass_orders p ON p.order_id = s.id WHERE s.first_paid_at IS NOT NULL ORDER BY s.created_at DESC LIMIT 300`);
  return rows.map((r) => ({ ...r, ...fix(r), got: Number(r.got), payments: Number(r.payments) }));
}
export const yearNow = () => yearPrice();
