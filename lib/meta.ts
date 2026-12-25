import "server-only";
import crypto from "crypto";
import { one, run } from "./db";
import { SITE_URL } from "./env";

/**
 * Meta Conversions API: the server tells Meta about a Lead (house estimate opened with a mobile number) and a Purchase,
 * so they are counted even when a phone blocks the browser Pixel. Both sides send the same event id, so Meta counts one.
 *
 * Off until META_CAPI_TOKEN is set: without it nothing is sent and nothing is stored.
 * Nothing here may slow down or break a form or an order: every function returns at once and never throws.
 * Mobile and email leave only as SHA-256. Meta's error text can repeat the token, so only its number is logged.
 */
const VERSION = "v26.0";
const KEEP_MS = 7 * 86400_000; // Meta refuses events older than 7 days; the browser details of an unpaid order go then too
const pixel = () => (process.env.NEXT_PUBLIC_FB_PIXEL_ID || "").replace(/\D/g, "");
const token = () => (process.env.META_CAPI_TOKEN || "").trim();
export const metaServerOn = () => Boolean(token() && pixel());

type Browser = { ip?: string; ua: string; fbp?: string; fbc?: string; url: string };
type Person = { id?: string | null; phone?: string | null; email?: string | null };

const sha = (v: string) => crypto.createHash("sha256").update(v, "utf8").digest("hex");
const cookie = (req: Request, name: string) => (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1);

/** Unpaid orders' browser details go after 7 days: checked at every order and four times a day. */
let timer: NodeJS.Timeout | null = null;
function purge() {
  if (!timer) { timer = setInterval(purge, 6 * 3600_000); timer.unref(); }
  void run("DELETE FROM meta_orders WHERE created_at < ?", [Date.now() - KEEP_MS]).catch(() => console.error("meta purge failed"));
}

/** What Meta needs to know the visit again. The address goes without its ?part, which can hold a contact or a token. */
export function browserOf(req: Request): Browser | null {
  const ua = (req.headers.get("user-agent") || "").slice(0, 500);
  if (!ua) return null; // required by Meta for website events
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "").trim();
  const good = (v?: string) => (v && /^fb\.\d+\.\d+\.[\w.-]{1,400}$/.test(v) ? v : undefined);
  let url = SITE_URL, click: string | null = null;
  try {
    const from = new URL(req.headers.get("referer") || "");
    if (from.host === new URL(SITE_URL).host) { url = from.origin + from.pathname; click = from.searchParams.get("fbclid"); }
  } catch { /* no page address: the site's own is used */ }
  return { ip: /^[\da-f.:]{3,45}$/i.test(ip) ? ip : undefined, ua, fbp: good(cookie(req, "_fbp")), fbc: good(cookie(req, "_fbc")) ?? good(click ? `fb.1.${Date.now()}.${click}` : undefined), url };
}

/** One event in Meta's shape. */
export function metaEvent(name: "Lead" | "Purchase", id: string, at: number, b: Browser, who: Person, data: Record<string, unknown>) {
  const phone = (who.phone || "").replace(/\D/g, "").replace(/^0+/, ""), email = (who.email || "").trim().toLowerCase();
  const user: Record<string, unknown> = { client_user_agent: b.ua, country: [sha("in")] };
  if (b.ip) user.client_ip_address = b.ip;
  if (b.fbp) user.fbp = b.fbp;
  if (b.fbc) user.fbc = b.fbc;
  if (phone) user.ph = [sha(phone)];
  if (email) user.em = [sha(email)];
  if (who.id) user.external_id = [sha(who.id)];
  return { event_name: name, event_time: Math.floor(at / 1000), event_id: id, event_source_url: b.url, action_source: "website", user_data: user, custom_data: data };
}

/** Up to three tries. Only a network fault, a busy or a broken answer is tried again; a refusal is not. */
export async function deliver(event: ReturnType<typeof metaEvent>, waits = [0, 5_000, 60_000]) {
  for (const ms of waits) {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    let status = 0, code = "";
    try {
      const res = await fetch(`https://graph.facebook.com/${VERSION}/${pixel()}/events`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: [event], access_token: token() }), cache: "no-store", signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) return true;
      status = res.status; code = String((await res.json().catch(() => null))?.error?.code ?? "").replace(/\D/g, "");
    } catch { /* no answer */ }
    console.error(`meta ${event.event_name} not sent: http ${status} code ${code || "-"}`);
    if (status && status < 500 && status !== 429 && !["1", "2", "4", "17", "80004"].includes(code)) return false;
  }
  return false;
}

/** The page sends its own event id only when the visitor first gives a number, the moment its Pixel counts a Lead. */
export function leadToMeta(req: Request, eventId: unknown, mobile: string) {
  try {
    if (!metaServerOn() || typeof eventId !== "string" || !/^[\w-]{16,64}$/.test(eventId)) return;
    purge();
    const b = browserOf(req);
    if (b) void deliver(metaEvent("Lead", eventId, Date.now(), b, { phone: mobile }, { content_name: "ghar-kharch" })).catch(() => {});
  } catch { console.error("meta lead skipped"); }
}

/** Keeps the browser details beside a new order: the payment may be confirmed later by Razorpay, with no browser there. */
export async function rememberBrowser(req: Request, orderId: string) {
  try {
    if (!metaServerOn()) return;
    const b = browserOf(req);
    if (!b) return;
    purge();
    await run("REPLACE INTO meta_orders (order_id, browser, created_at) VALUES (?, ?, ?)", [orderId, JSON.stringify(b), Date.now()]);
  } catch { console.error("meta order note skipped"); }
}

/** Called when an order turns paid, by the page or by Razorpay's notice. Deleting the note first makes sure only one of them sends. */
export function purchaseToMeta(order: { id: string; user_id: string; product_slug: string; addon_slug?: string | null; amount: number }) {
  if (!metaServerOn()) return;
  void (async () => {
    const note = await one<{ browser: string }>("SELECT browser FROM meta_orders WHERE order_id = ?", [order.id]);
    if (!note || !(await run("DELETE FROM meta_orders WHERE order_id = ?", [order.id])).changes) return;
    const who = await one<{ id: string; phone: string | null; email: string | null }>("SELECT id, phone, email FROM users WHERE id = ?", [order.user_id]);
    const ids = [order.product_slug, ...(order.addon_slug ? [order.addon_slug] : [])];
    await deliver(metaEvent("Purchase", order.id, Date.now(), JSON.parse(note.browser), who ?? {}, { value: Number(order.amount), currency: "INR", content_ids: ids, content_type: "product", content_name: order.product_slug }));
  })().catch(() => console.error("meta purchase skipped"));
}
