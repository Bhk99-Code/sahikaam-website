import "server-only";
import crypto from "crypto";
import { findProduct } from "./data";
import { all, one, run } from "./db";
import { ADMIN_EMAILS, SITE_URL } from "./env";
import { payStepsByOrder } from "./ghar/paySteps";
import { GHAR_SLUG, rules, SHORT_SLUG } from "./ghar/server";
import { PASS_SLUG } from "./pass";
import { cityLabel } from "../public/ghar/cities.js";
import { STATES } from "../public/ghar/words.js";

/**
 * Numbers for the owner's own dashboard (app.sahikaam.com): visits, where they came from, estimates and orders.
 * The dashboard's server fetches them itself (app/api/dash-feed) and signs each request; this is its public key, which opens nothing.
 * A visit keeps a random number, the page, the ad or site it came from and phone/computer. No IP address, name or number is kept with it.
 */
const FEED_KEY = "MCowBQYDK2VwAyEASBUQ7qUoxvQkmra7Rfeb8xiruhvWnUS7HFE4Qtp+dI8=";
const COOKIE = "sk_visit", DAY = 86_400_000, KEEP_MS = 90 * DAY, CREDIT_MS = 7 * DAY;
type Utm = Record<string, string>;

const cookie = (req: Request) => (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
const sidOf = (req: Request) => { const v = cookie(req); return v && /^[\w-]{22}$/.test(v) ? v : null; };
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch/i;
const clean = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 150);

/** The ad's own tags if the link has them, else the click mark Meta or Google adds, else the site the visitor came from. Null = came directly. */
export function sourceOf(search: unknown, referrer: unknown): { utm: Utm | null; ref: string | null } {
  const q = new URLSearchParams(typeof search === "string" ? search.slice(0, 3000) : ""), utm: Utm = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"]) { const v = clean(q.get(k)); if (v) utm[k] = v; }
  let host = "";
  try { host = new URL(String(referrer)).hostname.replace(/^www\./, "").slice(0, 100); } catch { /* none */ }
  const own = new URL(SITE_URL).hostname.replace(/^www\./, "");
  if (host === own || host.endsWith("." + own) || host.endsWith("razorpay.com")) host = "";
  const known = /instagram\.com$/.test(host) ? "instagram" : /(facebook|fb)\.com$/.test(host) ? "facebook" : /(^|\.)google\./.test(host) ? "google" : /whatsapp\.com$|wa\.me$/.test(host) ? "whatsapp" : host;
  if (!utm.utm_source) {
    if (q.get("fbclid")) Object.assign(utm, { utm_source: known === "instagram" ? "instagram" : "facebook", utm_medium: utm.utm_medium ?? "click" });
    else if (q.get("gclid")) Object.assign(utm, { utm_source: "google", utm_medium: utm.utm_medium ?? "ads" });
    else if (known) Object.assign(utm, { utm_source: known, utm_medium: utm.utm_medium ?? "referral" });
  }
  return { utm: Object.keys(utm).length ? utm : null, ref: host ? `https://${host}/` : null };
}

let timer: NodeJS.Timeout | null = null;
function purge() {
  if (timer) return;
  const go = () => void run("DELETE FROM visits WHERE created_at < ?", [Date.now() - KEEP_MS]).catch(() => console.error("visits purge failed"));
  timer = setInterval(go, 6 * 3600_000); timer.unref(); go();
}

/** Saves one opened page. Returns the cookie to set for a first-time visitor. */
export async function saveVisit(req: Request, body: any): Promise<string | null> {
  const ua = req.headers.get("user-agent") || "", path = String(body?.p ?? "");
  if (!ua || BOT.test(ua) || !/^\/[\w\-./%]{0,190}$/.test(path)) return null;
  const old = sidOf(req), sid = old ?? crypto.randomBytes(16).toString("base64url"), { utm, ref } = sourceOf(body?.q, body?.r);
  const device = /ipad|tablet/i.test(ua) ? "tablet" : /mobile|android|iphone/i.test(ua) ? "mobile" : "desktop";
  await run("INSERT INTO visits (sid, path, utm, ref, device, created_at) VALUES (?, ?, ?, ?, ?, ?)", [sid, path, utm && JSON.stringify(utm), ref, device, Date.now()]);
  purge();
  return old ? null : `${COOKIE}=${sid}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${SITE_URL.startsWith("https") ? "; Secure" : ""}`;
}

/** Remembers where the person behind a new estimate or order came from: their last visit from outside in 7 days. Never stops the sale. */
export async function rememberSource(req: Request, ref: string) {
  try {
    const sid = sidOf(req);
    if (!sid) return;
    const v = await one<{ utm: string }>("SELECT utm FROM visits WHERE sid = ? AND utm IS NOT NULL AND created_at > ? ORDER BY created_at DESC LIMIT 1", [sid, Date.now() - CREDIT_MS]);
    if (v) await run("REPLACE INTO sources (ref, utm, created_at) VALUES (?, ?, ?)", [ref, v.utm, Date.now()]);
  } catch { console.error("source not saved"); }
}

/** Only the dashboard's server can sign with the private half of FEED_KEY. A signature is good for two minutes and for one address. */
export function signedByDashboard(req: Request) {
  const at = Number(req.headers.get("x-dash-time")), sig = req.headers.get("x-dash-sign") || "", u = new URL(req.url);
  if (!sig || !Number.isFinite(at) || Math.abs(Date.now() - at) > 120_000) return false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(FEED_KEY, "base64"), format: "der", type: "spki" });
    return crypto.verify(null, Buffer.from(`${at}\n${u.pathname}${u.search}`), key, Buffer.from(sig, "base64"));
  } catch { return false; }
}

const parse = (s: unknown) => { try { return JSON.parse(String(s ?? "")) ?? {}; } catch { return {}; } };

/** Everything the dashboard shows. Orders and estimates come whole each time (they are few, and an order changes when it is paid); visits come after a number. */
export async function feed(afterVisit: number) {
  const state = new Map<string, string>();
  try { for (const [s, l] of Object.entries(rules().cities.states as Record<string, [string][]>)) for (const c of l) state.set(c[0], STATES[s] ?? s); } catch { /* rate files not here */ }
  const ownPhones = (process.env.WHATSAPP_ONLY || "").split(",").map((x) => x.replace(/\D/g, "").slice(-10)).filter(Boolean);
  const mine = (email: unknown, phone: unknown) => ADMIN_EMAILS.includes(String(email ?? "").toLowerCase()) || ownPhones.includes(String(phone ?? "").replace(/\D/g, "").slice(-10));
  const house = (answers: unknown) => {
    const a = parse(answers);
    return { city: a.city ? cityLabel(a.city, "en") : "", state: state.get(a.city) ?? "", plot: a.w && a.l ? `${a.w}×${a.l} ft` : "", floors: a.floors ?? null, beds: a.beds ?? null };
  };
  const [orders, leads, visits, stops, steps] = await Promise.all([
    all<any>(`SELECT o.id, o.product_slug, o.addon_slug, o.amount, o.coupon_code, o.razorpay_order_id, o.status, o.created_at, o.paid_at, u.name, u.email, u.phone, u.city,
      l.name AS lead_name, l.mobile, l.answers, l.source AS lead_source, s.utm, p.utm AS lead_utm, w.order_id AS wa
      FROM orders o LEFT JOIN users u ON u.id = o.user_id LEFT JOIN house_leads l ON l.order_id = o.id
      LEFT JOIN sources s ON s.ref = o.id LEFT JOIN sources p ON p.ref = COALESCE(l.parent_id, l.id) LEFT JOIN wa_sales w ON w.order_id = o.id AND w.url <> '' ORDER BY o.created_at`),
    all<any>(`SELECT l.id, l.name, l.mobile, l.answers, l.low, l.high, l.lang, l.source, l.created_at, l.wa_line, s.utm, c.result,
      EXISTS (SELECT 1 FROM house_leads k JOIN orders o ON o.id = k.order_id WHERE o.status = 'paid' AND o.product_slug = '${GHAR_SLUG}' AND (k.id = l.id OR k.parent_id = l.id OR (k.source = 'again' AND k.mobile = l.mobile AND k.answers = l.answers))) AS paid,
      EXISTS (SELECT 1 FROM house_leads k JOIN orders o ON o.id = k.order_id WHERE o.status = 'paid' AND o.product_slug = '${SHORT_SLUG}' AND k.parent_id = l.id) AS paid_short
      FROM house_leads l LEFT JOIN sources s ON s.ref = l.id LEFT JOIN lead_calls c ON c.mobile = l.mobile
      WHERE (l.source IS NULL OR l.source <> 'again') AND l.parent_id IS NULL ORDER BY l.created_at`),
    all<any>("SELECT id, sid, path, utm, ref, device, created_at FROM visits WHERE id > ? ORDER BY id LIMIT 5000", [afterVisit]),
    all<any>("SELECT who FROM wa_stops"),
    payStepsByOrder(),
  ]);
  const title = (slug: string | null) => (slug === SHORT_SLUG ? "घर खर्च की छोटी रिपोर्ट, सिर्फ़ ढाँचा" : slug === PASS_SLUG ? "किताबों का महीने वाला पास" : slug ? findProduct(slug)?.title ?? slug : null), chat = { utm_source: "whatsapp", utm_medium: "chat" };
  return {
    now: Date.now(),
    orders: orders.map((o) => ({
      id: o.id, slug: o.product_slug, title: title(o.product_slug), addon: title(o.addon_slug), amount: Number(o.amount), coupon: o.coupon_code, rzp: o.wa || String(o.razorpay_order_id ?? "").startsWith("plink_") ? null : o.razorpay_order_id,
      status: o.status, created: Number(o.created_at), paid: o.paid_at ? Number(o.paid_at) : null, name: o.lead_name || o.name, email: o.email, phone: o.mobile || o.phone,
      ...(o.answers ? house(o.answers) : { city: o.city || "", state: "" }), whatsapp: Boolean(o.wa), utm: parse(o.utm ?? o.lead_utm ?? (o.wa || o.lead_source === "whatsapp" ? JSON.stringify(chat) : "{}")), mine: mine(o.email, o.mobile || o.phone), steps: steps.get(o.id) ?? [],
    })),
    leads: leads.map((l) => ({
      id: l.id, name: l.name, phone: l.mobile, ...house(l.answers), low: Number(l.low), high: Number(l.high), lang: l.lang, whatsapp: l.source === "whatsapp", created: Number(l.created_at),
      may: Boolean(l.wa_line), called: l.result, paid: Boolean(Number(l.paid)), short: Boolean(Number(l.paid_short)), utm: parse(l.utm ?? (l.source === "whatsapp" ? JSON.stringify(chat) : "{}")), mine: mine(null, l.mobile),
    })),
    visits: visits.map((v) => ({ id: Number(v.id), sid: v.sid, path: v.path, utm: v.utm ? parse(v.utm) : null, ref: v.ref, device: v.device, created: Number(v.created_at) })),
    stops: stops.map((s) => s.who),
  };
}
