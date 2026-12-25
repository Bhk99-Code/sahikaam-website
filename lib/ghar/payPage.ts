import "server-only";
import { all, one } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { SITE_URL } from "@/lib/env";
import { createPaymentLink, createRazorpayOrder, paymentLinkUrl } from "@/lib/razorpay";
import { confirmGharOrder } from "./confirm";
import { SHORT_SLUG } from "./server";

/**
 * Two ways to the same payment. In an ordinary browser Razorpay's window opens over our page. Inside Facebook's and Instagram's own
 * browsers that window may not appear (Razorpay says so itself), so there the buyer goes to Razorpay's own page, a payment link,
 * and comes back through app/ghar-back. A link's id ("plink_…") stands in orders.razorpay_order_id, as for the WhatsApp sales.
 */
const LINK_MS = 24 * 3600_000;
export const isLink = (rzpId: string) => rzpId.startsWith("plink_");

export async function startPayment(asPage: boolean, amount: number, orderId: string, mobile: string, name: string, notes: Record<string, string>, long: boolean): Promise<{ id: string; url?: string }> {
  if (!asPage) return createRazorpayOrder(amount, orderId, notes);
  const l = await createPaymentLink(amount, orderId, mobile, name, Date.now() + LINK_MS, `${SITE_URL}/ghar-back/${orderId}/${downloadToken(orderId)}${long ? "?p=long" : ""}`, notes.addon ? "Ghar kharch report + 7 books" : notes.product === SHORT_SLUG ? "Ghar ke dhanche ki report" : "Ghar kharch report");
  return { id: l.id, url: l.short_url };
}

/** The unpaid order from a moment ago, if it can be paid in the wanted way: its page address, "" for the window, null = make a new one. */
export async function reuse(asPage: boolean, orderId: string, rzpId: string): Promise<string | null> {
  if (isLink(rzpId) !== asPage) return null;
  if (!asPage) return "";
  if (await one("SELECT order_id FROM wa_sales WHERE order_id = ?", [orderId])) return null; // a link of the WhatsApp chat leads back there
  return paymentLinkUrl(rzpId).catch(() => null);
}

/** Razorpay told us of a payment with an order number we never saw. It may belong to one of these pages, whose buyer has not come back. */
export async function settlePages() {
  const open = await all<{ id: string }>("SELECT o.id FROM orders o LEFT JOIN wa_sales w ON w.order_id = o.id WHERE o.status = 'created' AND o.razorpay_order_id LIKE 'plink%' AND w.order_id IS NULL AND o.created_at > ? ORDER BY o.created_at DESC LIMIT 40", [Date.now() - LINK_MS - 3600_000]);
  for (const o of open) await confirmGharOrder(o.id);
}
