import "server-only";
import { all } from "@/lib/db";
import { ADMIN_EMAILS } from "@/lib/env";
import { ourNumber } from "@/lib/whatsapp";
import { greeting } from "./waName";
import { homeLine, money } from "./waWords";

/**
 * The house leads as a list for a WhatsApp broadcast from the dashboard (Broadcasts > Upload Excel/CSV): one row per number, made fresh at every download. Nothing is sent from here.
 * phone, then the three variables of the offer template: "हरिओम जी", "30×50 G+1 3BHK", "₹34.5 से 42 लाख".
 * Left out: whoever bought any report, whoever stopped our messages, whoever saw no WhatsApp line on the form, the English page (the templates are Hindi), the owner's own and false numbers.
 */
export async function broadcastRows(): Promise<[string, string, string, string][]> {
  const tail = (s: string | null) => (s ?? "").replace(/\D/g, "").slice(-10);
  const [leads, names, paid, stops, owners, ours] = await Promise.all([
    all<{ mobile: string; answers: string; low: number; high: number }>("SELECT mobile, answers, low, high FROM house_leads WHERE wa_line IS NOT NULL AND lang = 'hi' AND parent_id IS NULL AND (source IS NULL OR source NOT IN ('again', 'whatsapp')) ORDER BY created_at DESC"),
    all<{ mobile: string; name: string }>("SELECT mobile, name FROM house_leads WHERE name IS NOT NULL AND name <> '' ORDER BY created_at DESC"),
    all<{ mobile: string }>("SELECT DISTINCT l.mobile FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE o.status = 'paid'"),
    all<{ who: string }>("SELECT who FROM wa_stops"),
    ADMIN_EMAILS.length ? all<{ phone: string | null; whatsapp: string | null }>(`SELECT phone, whatsapp FROM users WHERE LOWER(email) IN (${ADMIN_EMAILS.map(() => "?").join(", ")})`, ADMIN_EMAILS) : [],
    ourNumber(),
  ]);
  const seen = new Set([ours, ...paid.map((r) => r.mobile), ...stops.map((r) => r.who), ...owners.flatMap((o) => [o.phone, o.whatsapp])].map(tail)), called = new Map<string, string>();
  for (const r of names) if (!called.has(tail(r.mobile))) called.set(tail(r.mobile), r.name);
  const rows: [string, string, string, string][] = [];
  for (const l of leads) {
    const t = tail(l.mobile);
    if (seen.has(t) || !/^\+91[6-9]\d{9}$/.test(l.mobile) || /^(\d)\1{9}$|^9876543210$/.test(t)) continue;
    seen.add(t); // the newest estimate of a number is the one that counts
    // No comma in any value, so that the simplest reader of such files takes the columns apart rightly.
    rows.push(["91" + t, greeting(called.get(t) ?? null), homeLine(JSON.parse(l.answers)), money(Number(l.low), Number(l.high))].map((v) => v.replace(/[,"\r\n]+/g, "")) as [string, string, string, string]);
  }
  return rows;
}
