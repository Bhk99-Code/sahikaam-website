import "server-only";
import { all, one, run } from "../db";
import { validDownloadToken } from "../downloadToken";

/**
 * Where a buyer stopped in the payment window. Razorpay only knows an order once a way to pay is picked, so the page tells the rest itself:
 * asked = our page called the window, shown = Razorpay's window really drew itself, closed = shut without paying,
 * failed = Razorpay said no (with its reason), blocked = the window could not be started at all.
 * "asked" with no "shown" after it means the buyer saw no window. Nothing about the person is kept, and a lost note never stops a payment.
 */
export const STEPS = ["asked", "shown", "closed", "failed", "blocked"];
const word = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 60) || null;
// Razorpay's own sentence. Anything that could be a number, an email or a UPI id is taken out first.
const text = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\S*@\S*/g, "…").replace(/\d[\d\s-]{4,}\d/g, "…").trim().slice(0, 200) || null;
export const appOf = (ua: string) => (/instagram/i.test(ua) ? "instagram" : /FBAN|FBAV|FB_IAB/.test(ua) ? "facebook" : null);

export async function savePayStep(req: Request, b: any) {
  const id = String(b?.id ?? ""), step = String(b?.s ?? "");
  if (!STEPS.includes(step) || id.length > 36 || !validDownloadToken(id, String(b?.t ?? ""))) return false;
  // At most 40 notes for one order. Two can arrive in the same moment, which the shared limiter (lib/rateLimit.ts) would drop.
  if (Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM pay_steps WHERE order_id = ?", [id]))?.n) >= 40) return false;
  await run("INSERT INTO pay_steps (order_id, step, reason, detail, app, created_at) VALUES (?, ?, ?, ?, ?, ?)", [id, step, word(b.r), text(b.d), appOf(req.headers.get("user-agent") || ""), Date.now()]);
  return true;
}

/** For the owner's dashboard: order id -> its steps, oldest first. */
export async function payStepsByOrder() {
  const map = new Map<string, { step: string; reason: string | null; detail: string | null; app: string | null; at: number }[]>();
  try {
    for (const r of await all<any>("SELECT order_id, step, reason, detail, app, created_at FROM pay_steps ORDER BY id")) {
      const list = map.get(r.order_id) ?? [];
      list.push({ step: r.step, reason: r.reason, detail: r.detail, app: r.app, at: Number(r.created_at) });
      map.set(r.order_id, list);
    }
  } catch { console.error("pay steps not read"); }
  return map;
}
