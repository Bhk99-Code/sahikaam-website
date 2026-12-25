import "server-only";
import { all, one, run } from "@/lib/db";

/** What the owner's lists show about one number: called or not, and written to on WhatsApp or not. Nothing in this file sends anything. */
export type Marks = { pending: boolean; result: "talked" | "again" | null; at: number | null; messages: number; chat: boolean; work: string | null };
export const NO_MARKS: Marks = { pending: false, result: null, at: null, messages: 0, chat: false, work: null };

export async function marksOf(mobiles: string[]): Promise<Map<string, Marks>> {
  const out = new Map<string, Marks>(), list = [...new Set(mobiles.filter(Boolean))];
  if (!list.length) return out;
  const spots = list.map(() => "?").join(", "), m = (k: string) => { const v = out.get(k) ?? { ...NO_MARKS }; out.set(k, v); return v; };
  for (const r of await all<any>(`SELECT mobile, pending_at, result, result_at FROM lead_calls WHERE mobile IN (${spots})`, list))
    Object.assign(m(r.mobile), { pending: r.pending_at != null, result: r.result === "talked" || r.result === "again" ? r.result : null, at: r.result_at != null ? Number(r.result_at) : null });
  // Follow-up messages handed to WhatsApp, without those it could not deliver.
  for (const r of await all<any>(`SELECT mobile, COUNT(*) AS n FROM wa_sent WHERE failed_at IS NULL AND mobile IN (${spots}) GROUP BY mobile`, list)) m(r.mobile).messages = Number(r.n);
  for (const r of await all<any>(`SELECT mobile, work FROM house_leads WHERE work IS NOT NULL AND mobile IN (${spots}) ORDER BY created_at`, list)) m(r.mobile).work = r.work;
  for (const r of await all<any>(`SELECT who FROM wa_chats WHERE who IN (${spots})`, list)) m(r.who).chat = true;
  return out;
}

/** press = Call was tapped; talked / again = the answer afterwards; cancel = no call was made after all. False when this number left no estimate. */
export async function saveCall(mobile: string, action: "press" | "talked" | "again" | "cancel"): Promise<boolean> {
  if (!(await one("SELECT id FROM house_leads WHERE mobile = ? LIMIT 1", [mobile]))) return false;
  const now = Date.now();
  if (!(await one("SELECT mobile FROM lead_calls WHERE mobile = ?", [mobile]))) await run("INSERT INTO lead_calls (mobile) VALUES (?)", [mobile]).catch(() => {}); // two taps at once: the row is there
  if (action === "press") await run("UPDATE lead_calls SET pending_at = ? WHERE mobile = ?", [now, mobile]);
  else if (action === "cancel") await run("UPDATE lead_calls SET pending_at = NULL WHERE mobile = ?", [mobile]);
  else await run("UPDATE lead_calls SET pending_at = NULL, result = ?, result_at = ? WHERE mobile = ?", [action, now, mobile]);
  return true;
}
