import "server-only";
import fs from "fs";
import path from "path";
import { all, one, run } from "@/lib/db";
import { gharDir } from "@/lib/storage";
import { allowed, followOn, type Out, stopped, waReady, waSend, waUpload } from "@/lib/whatsapp";
import { cityLabel } from "../../public/ghar/cities.js";
import { GHAR_SLUG } from "./server";
import { lookAtSales, tellOwner } from "./waSale";
import { houseLine, money } from "./waWords";

/**
 * For people who gave their number under the WhatsApp line on the form and left without buying:
 *   1. sk_sample_1, 5 minutes later: their budget and the sample report (PDF)
 *   2. sk_last_2, the next day, in the daytime: the last word, only to those who have not answered
 * Never more than these two per number. Before each one it is checked again: switched on, line shown, not on the block list, not bought.
 */
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, IST = 5.5 * HOUR;
const num = (k: string, d: number) => { const v = Number(process.env[k]); return process.env[k] && v >= 0 ? v : d; };
const firstWait = () => num("WHATSAPP_FIRST_MINUTES", 5) * MIN, lastWait = () => num("WHATSAPP_LAST_HOURS", 24) * HOUR;
/** What the three buttons of both templates bring back, in their order: yes, a question, no. */
export const REPLIES = ["yes", "talk", "stop"];

/** The last message goes only between 10 in the morning and 7 in the evening, India time. */
export function daytime(t: number) {
  const day = Math.floor((t + IST) / DAY) * DAY - IST, h = (t - day) / HOUR;
  return h < 10 ? day + 10 * HOUR : h < 19 ? t : day + DAY + 10 * HOUR;
}

/** Called right after a form is saved. Returns at once and never throws. line = the WhatsApp wording shown (house_leads.wa_line), null = none. */
export function startChain(mobile: string, leadId: string, line: string | null, lang: string) {
  if (!line || lang !== "hi" || !waReady()) return; // the templates are in Hindi, so the English page waits for its own
  startClock();
  void (async () => {
    if (await stopped(mobile)) return;
    const now = Date.now(), had = await one<{ step: number; ended: string | null; created_at: number }>("SELECT step, ended, created_at FROM wa_chain WHERE mobile = ?", [mobile]);
    if (had) {
      // Answers changed before the first message went: it carries the newest budget. Otherwise one chain in 90 days.
      if (!had.ended && Number(had.step) === 0) { await run("UPDATE wa_chain SET lead_id = ? WHERE mobile = ? AND step = 0", [leadId, mobile]); return; }
      if (!had.ended || now - Number(had.created_at) < 90 * DAY) return;
      await run("DELETE FROM wa_chain WHERE mobile = ?", [mobile]);
    }
    await run("INSERT INTO wa_chain (mobile, lead_id, step, next_at, ended, created_at) VALUES (?, ?, 0, ?, NULL, ?)", [mobile, leadId, now + firstWait(), now]);
  })().catch(() => console.error("wa chain not started"));
}

/** Somebody who writes to us or presses a button gets no last message. */
export const answered = (mobile: string) => run("UPDATE wa_chain SET ended = 'reply', next_at = NULL WHERE mobile = ? AND ended IS NULL AND step > 0", [mobile]);

/** The sample report, put with Meta once a week (Meta keeps a file for 30 days). */
let sample: { id: string; at: number } | null = null;
async function sampleFile() {
  const f = path.join(gharDir(), "sample-report.pdf"), name = "1000-sqft-namuna-report.pdf";
  if (!sample || Date.now() - sample.at > 7 * DAY) { const id = fs.existsSync(f) ? await waUpload(await fs.promises.readFile(f), name) : null; sample = id ? { id, at: Date.now() } : null; }
  return sample && { id: sample.id, name };
}

/** Token gone, not allowed, no payment method, number not registered, template not approved or not matching. */
const OURS = new Set(["10", "190", "200", "368", "131005", "131042", "131045", "133010", "132000", "132001", "132005", "132007", "132012", "132015", "132016"]);
let told = 0;
type Row = { mobile: string; lead_id: string; step: number; next_at: number };
export async function sendDue() {
  if (!followOn()) return;
  for (const r of await all<Row>("SELECT mobile, lead_id, step, next_at FROM wa_chain WHERE ended IS NULL AND next_at <= ? ORDER BY next_at LIMIT 50", [Date.now()])) {
    const now = Date.now(), step = Number(r.step), end = (why: string) => run("UPDATE wa_chain SET ended = ?, next_at = NULL WHERE mobile = ? AND ended IS NULL", [why, r.mobile]);
    const lead = await one<{ answers: string; low: number; high: number; wa_line: string | null }>("SELECT answers, low, high, wa_line FROM house_leads WHERE id = ?", [r.lead_id]);
    if (!lead?.wa_line) { await end("no line"); continue; }
    if (!allowed(r.mobile)) { await end("test"); continue; } // WHATSAPP_ONLY is set
    if (await stopped(r.mobile)) { await end("stop"); continue; }
    // Every report this number ever paid for counts, on the page or in a chat.
    if (await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.mobile = ? AND o.product_slug = ? AND o.status = 'paid'", [r.mobile, GHAR_SLUG])) { await end("bought"); continue; }
    // Switched off or broken for a while: a message that comes hours late only surprises people.
    if (now - Number(r.next_at) > (step ? DAY : 3 * HOUR)) { await end("late"); continue; }
    if (step && daytime(now) !== now) { await run("UPDATE wa_chain SET next_at = ? WHERE mobile = ? AND step = ?", [daytime(now), r.mobile, step]); continue; }
    const a = JSON.parse(lead.answers);
    let out: Out = { template: "sk_last_2", vars: [cityLabel(a.city, "hi", true)], replies: REPLIES };
    if (!step) {
      const file = await sampleFile();
      if (!file) { console.error("wa follow-up: sample-report.pdf is missing or Meta did not take it"); return; }
      out = { template: "sk_sample_1", vars: [money(Number(lead.low), Number(lead.high)), houseLine(a, cityLabel(a.city, "hi", true))], file, replies: REPLIES };
    }
    // Claimed before it is sent, so nothing can go twice.
    const next = step ? null : daytime(now + lastWait());
    if (!(await run("UPDATE wa_chain SET step = ?, next_at = ?, ended = ? WHERE mobile = ? AND step = ? AND ended IS NULL", [step + 1, next, next ? null : "done", r.mobile, step])).changes) continue;
    const res = await waSend(r.mobile, out);
    if (!res.ok && OURS.has(res.code ?? "")) {
      // Our account's fault, not this person's: put it back, tell the owner, try the rest later.
      await run("UPDATE wa_chain SET step = ?, next_at = ?, ended = NULL WHERE mobile = ?", [step, r.next_at, r.mobile]);
      if (now - told > 6 * HOUR) { told = now; await tellOwner("WhatsApp follow-up is stuck", `Meta refused our message with error ${res.code}. Look at the token, the payment method and the templates in WhatsApp Manager. Messages wait up to 3 hours, then they are dropped.`); }
      return;
    }
    if (!res.ok && res.code !== "timeout") await run("UPDATE wa_chain SET ended = ?, next_at = NULL WHERE mobile = ?", [`error ${res.code}`.slice(0, 20), r.mobile]);
  }
}

export async function tick() {
  const g = globalThis as any;
  if (g.__waBusy) return; g.__waBusy = true;
  try {
    await sendDue(); await lookAtSales();
    await run("DELETE FROM wa_seen WHERE seen_at < ?", [Date.now() - 9 * DAY]);
    await run("DELETE FROM wa_chats WHERE updated_at < ?", [Date.now() - 180 * DAY]);
    await run("DELETE FROM wa_forms WHERE made_at < ?", [Date.now() - 180 * DAY]);
  } catch (e: any) { console.error("wa tick", e?.message); } finally { g.__waBusy = false; }
}
/** One clock for the whole server, started by the routes that load this file. Next may load the file more than once, so it hangs on globalThis. */
export function startClock() {
  const g = globalThis as any;
  if (g.__waClock || !waReady()) return;
  g.__waClock = setInterval(() => void tick(), 30_000); g.__waClock.unref?.();
}
