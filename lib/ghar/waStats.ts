import "server-only";
import { all } from "@/lib/db";
import { GHAR_SLUG } from "./server";

export type StepCount = { step: number; sent: number; delivered: number; read: number; opened: number; paid: number; talked: number; stopped: number };
/** What came of each follow-up message, for the owner. Paid = a full report, which is what the messages offer, bought after this message and before the next one to the same number. */
export async function messageCounts(): Promise<StepCount[]> {
  const n = (test: string) => `SUM(CASE WHEN ${test} THEN 1 ELSE 0 END)`;
  const rows = await all<any>(`SELECT m.step, COUNT(*) AS sent, ${n("m.delivered_at IS NOT NULL OR m.read_at IS NOT NULL")} AS delivered, ${n("m.read_at IS NOT NULL")} AS seen, ${n("m.opened_at IS NOT NULL")} AS opened,
    ${n("m.talk_at IS NOT NULL")} AS talked, ${n("m.stop_at IS NOT NULL")} AS stopped,
    ${n(`EXISTS (SELECT 1 FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.mobile = m.mobile AND o.status = 'paid' AND o.product_slug = '${GHAR_SLUG}' AND o.paid_at >= m.sent_at
      AND NOT EXISTS (SELECT 1 FROM wa_sent x WHERE x.mobile = m.mobile AND x.sent_at > m.sent_at AND x.sent_at <= o.paid_at))`)} AS paid
    FROM wa_sent m WHERE m.failed_at IS NULL GROUP BY m.step`);
  return rows.map((r) => ({ step: Number(r.step), sent: Number(r.sent), delivered: Number(r.delivered), read: Number(r.seen), opened: Number(r.opened), paid: Number(r.paid), talked: Number(r.talked), stopped: Number(r.stopped) }));
}
