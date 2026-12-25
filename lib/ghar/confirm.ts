import "server-only";
import { one } from "@/lib/db";
import { markPaidAndGrant } from "@/lib/grant";
import { capturedPayment } from "@/lib/razorpay";
import { isGhar } from "./server";

/**
 * True when this order of a report, full or short, is paid. If our own record says no, Razorpay is asked once, because the buyer has no email
 * to fall back on: the page may have closed (a UPI app can do that) and the webhook may be late or off.
 */
export async function confirmGharOrder(id: string): Promise<boolean> {
  const o = await one<{ product_slug: string; status: string; razorpay_order_id: string }>("SELECT product_slug, status, razorpay_order_id FROM orders WHERE id = ?", [id]);
  if (!o || !isGhar(o.product_slug)) return false;
  if (o.status === "paid") return true;
  try {
    const p = await capturedPayment(o.razorpay_order_id);
    return p ? (await markPaidAndGrant(o.razorpay_order_id, p.id, Number(p.amount))).ok : false;
  } catch (e) { console.error("ghar confirm", e); return false; }
}
