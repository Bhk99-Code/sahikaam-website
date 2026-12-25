import "server-only";
import { one, run } from "@/lib/db";
import { allowed, followOn, stopped } from "@/lib/whatsapp";

/**
 * A report was just bought on the site. It goes to the buyer's WhatsApp too, by the same road as one sold in a chat (waSale.ts).
 * Such a row in wa_sales has no payment link: url = "".
 * Only for a number given under the WhatsApp line, a Hindi report, and the report alone: with the books the sum is not ₹499, which the message names.
 * This file is loaded by lib/grant.ts, so what itself needs grant.ts is loaded only when it is used.
 */
export async function noteSiteSale(orderId: string): Promise<void> {
  if (!followOn() || (await one("SELECT order_id FROM wa_sales WHERE order_id = ?", [orderId]))) return; // sold in a chat: on its way already
  const l = await one<{ mobile: string; lang: string; addon_slug: string | null }>("SELECT l.mobile, l.lang, o.addon_slug FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE o.id = ?", [orderId]);
  if (!l || l.lang !== "hi" || l.addon_slug || !allowed(l.mobile) || (await stopped(l.mobile))) return;
  // A copy of an estimate does not carry the mark, so any form of this number counts.
  if (!(await one("SELECT id FROM house_leads WHERE mobile = ? AND wa_line IS NOT NULL", [l.mobile]))) return;
  const now = Date.now();
  await run("INSERT INTO wa_sales (order_id, who, url, expires_at, created_at, next_at, done, tries) VALUES (?, ?, '', ?, ?, ?, 0, 0)", [orderId, l.mobile, now, now, now]);
  (await import("./waFollow")).startClock();
  (await import("./waSale")).lookNow();
}
