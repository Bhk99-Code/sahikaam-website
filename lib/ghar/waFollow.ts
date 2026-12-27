import "server-only";
import crypto from "crypto";
import { all, one, run } from "@/lib/db";
import { ADMIN_EMAILS, SITE_URL } from "@/lib/env";
import { allowed, followOn, inTurn, type Out, ourNumber, stopped, testing, waReady, waSend } from "@/lib/whatsapp";
import { confirmGharOrder } from "./confirm";
import { GHAR_PRICE, GHAR_SLUG } from "./server";
import { greeting, nameOf } from "./waName";
import { lookAtSales, tellOwner } from "./waSale";
import { homeLine, money, OFFER_PRICE, OFFER_TEMPLATE, plotLine, WORKS } from "./waWords";

/**
 * For people who gave their number under the WhatsApp line on the form and left without buying (templates, approved by Meta):
 *   1. 5 minutes later: their budget and a button that opens the payment for their own report. Which template goes is decided by the price charged at that moment (FIRST)
 *   2. sk_work_ask, the next day, in the daytime: how is the work being done? Each of the three answers brings its own word (waChat.ts)
 * For anybody who has written to us, has a budget and has not bought (an ordinary message, inside WhatsApp's 24 hours):
 *   3. once, about 5 hours after their last word, in the daytime
 * Never more than these three per number. Before each one it is checked again: switched on, not on the block list, not bought, no question of theirs open.
 *
 * Since 27 Dec 2026 (the owner's word) only message 1 goes by itself: ONE per person, and after it we speak only when they do. WHATSAPP_MORE=1 brings 2 and 3 back.
 */
const more = () => process.env.WHATSAPP_MORE === "1";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, IST = 5.5 * HOUR;
const num = (k: string, d: number) => { const v = Number(process.env[k]); return process.env[k] && v >= 0 ? v : d; };
const firstWait = () => num("WHATSAPP_FIRST_MINUTES", 5) * MIN, lastWait = () => num("WHATSAPP_LAST_HOURS", 24) * HOUR;
const nudgeWait = () => num("WHATSAPP_NUDGE_HOURS", 5) * HOUR;

/** Messages 2 and 3 go only between 10 in the morning and 7 in the evening, India time. */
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
      if (!had.ended && Number(had.step) === 0) {
        await run("UPDATE wa_chain SET lead_id = ? WHERE mobile = ? AND step = 0", [leadId, mobile]);
        // Waiting for a place among the held-back ones (catchUp), and here again just now: like a new one.
        await run("UPDATE wa_chain SET next_at = ?, created_at = ? WHERE mobile = ? AND step = 0 AND next_at > ?", [now + firstWait(), now, mobile, now + firstWait()]);
        return;
      }
      if (!had.ended || now - Number(had.created_at) < 90 * DAY) return;
      await run("DELETE FROM wa_chain WHERE mobile = ?", [mobile]);
    }
    await run("INSERT INTO wa_chain (mobile, lead_id, step, next_at, ended, created_at) VALUES (?, ?, 0, ?, NULL, ?)", [mobile, leadId, now + firstWait(), now]);
  })().catch(() => console.error("wa chain not started"));
}

/**
 * While WHATSAPP_ONLY was set, everybody else's messages were held back (ended "test"). When it is opened for customers, they get their place:
 * the same messages from the first one on, newest estimate first, one every 14 seconds (about 250 an hour) between 10 and 7. Numbers that got something during the test were ours.
 */
const EVERY = 14_000, OLD = 14 * DAY;
/**
 * Meta lets a new number write first to 250 different people in any 24 hours, everything counted together; what is above that is refused and lost. So the held-back ones
 * take at most HELD places, people who filled the form just now may use up to ALL, and the last few stay free for reports that were paid for (waSale.ts). The rest wait for the next free place.
 */
const HELD = 200, ALL = 240;
async function freeAt(max: number): Promise<number> {
  const had = await all<{ t: number }>("SELECT MAX(sent_at) AS t FROM wa_sent WHERE failed_at IS NULL AND sent_at > ? GROUP BY who ORDER BY t", [Date.now() - DAY]);
  return had.length < max ? 0 : Number(had[had.length - max].t) + DAY + MIN;
}
export async function catchUp(): Promise<number> {
  if (!followOn() || testing()) return 0;
  const now = Date.now(), ours = "+" + (await ourNumber());
  const rows = await all<{ mobile: string; ended: string | null }>(`SELECT l.mobile, MAX(c.ended) AS ended FROM house_leads l LEFT JOIN wa_chain c ON c.mobile = l.mobile
    WHERE l.wa_line IS NOT NULL AND l.lang = 'hi' AND l.parent_id IS NULL AND (l.source IS NULL OR l.source NOT IN ('again', 'whatsapp')) AND l.created_at > ? AND l.created_at < ?
      AND (c.mobile IS NULL OR c.ended = 'test')
      AND NOT EXISTS (SELECT 1 FROM wa_stops s WHERE s.who = l.mobile) AND NOT EXISTS (SELECT 1 FROM wa_chats t WHERE t.who = l.mobile) AND NOT EXISTS (SELECT 1 FROM wa_sent w WHERE w.mobile = l.mobile)
      AND NOT EXISTS (SELECT 1 FROM lead_calls h WHERE h.mobile = l.mobile AND h.own_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM house_leads k JOIN orders o ON o.id = k.order_id WHERE k.mobile = l.mobile AND o.status = 'paid')
    GROUP BY l.mobile ORDER BY MAX(l.created_at) DESC`, [now - OLD, now - MIN]);
  const owners = ADMIN_EMAILS.length ? await all<{ phone: string | null; whatsapp: string | null }>(`SELECT phone, whatsapp FROM users WHERE LOWER(email) IN (${ADMIN_EMAILS.map(() => "?").join(", ")})`, ADMIN_EMAILS) : [];
  const tail = (s: string | null) => (s ?? "").replace(/\D/g, "").slice(-10), skip = new Set([tail(ours), ...owners.flatMap((o) => [tail(o.phone), tail(o.whatsapp)])].filter(Boolean));
  // The next place comes after everybody already waiting for one, also when the site starts again in between.
  const last = await one<{ t: number | null }>("SELECT MAX(next_at) AS t FROM wa_chain WHERE ended IS NULL AND step = 0");
  let at = Math.max(now + 5 * MIN, Number(last?.t ?? 0)), n = 0;
  for (const r of rows) {
    if (skip.has(tail(r.mobile)) || /^(\d)\1{9}$|^9876543210$/.test(tail(r.mobile))) continue;
    const lead = await one<{ id: string }>("SELECT id FROM house_leads WHERE mobile = ? AND wa_line IS NOT NULL AND lang = 'hi' AND parent_id IS NULL AND (source IS NULL OR source NOT IN ('again', 'whatsapp')) ORDER BY created_at DESC LIMIT 1", [r.mobile]);
    if (!lead) continue;
    at = daytime(at + EVERY);
    if (r.ended) { if (!(await run("UPDATE wa_chain SET lead_id = ?, step = 0, next_at = ?, ended = NULL, created_at = ? WHERE mobile = ? AND ended = 'test'", [lead.id, at, now, r.mobile])).changes) continue; }
    else if (!(await run("INSERT INTO wa_chain (mobile, lead_id, step, next_at, ended, created_at) VALUES (?, ?, 0, ?, NULL, ?)", [r.mobile, lead.id, at, now]).catch(() => null))) continue;
    n++;
  }
  if (n) console.log(`wa follow-up: ${n} held-back people get their place`);
  return n;
}
/** Once after every start of the site is enough: whoever fills the form later gets a place at once. */
async function catchUpOnce() {
  const g = globalThis as any;
  if (g.__waCaught || !followOn() || testing()) return;
  await catchUp(); g.__waCaught = true;
}

/**
 * The first message names a price, so it belongs to that price: sk_offer_199 ("was ₹499, now ₹199") can only go while the site really charges ₹199, and
 * sk_budget_pay only while it charges ₹499. For a price without its own template nothing goes out, and the people wait.
 */
const FIRST: Record<number, string> = { 499: "sk_budget_pay", [OFFER_PRICE]: OFFER_TEMPLATE };

export const payUrl = (id: string) => `${SITE_URL}/ghar-pay/${id}`;
/** Sends one follow-up message and keeps it in wa_sent, first, so that Meta's notices about it find it. */
async function sendKept(who: string, mobile: string, leadId: string, step: number, say: (id: string) => Out) {
  const id = crypto.randomBytes(12).toString("base64url");
  await run("INSERT INTO wa_sent (id, who, mobile, lead_id, step, sent_at) VALUES (?, ?, ?, ?, ?, ?)", [id, who, mobile, leadId, step, Date.now()]);
  const res = await waSend(who, say(id), id);
  if (res.id) await run("UPDATE wa_sent SET wamid = ? WHERE id = ?", [res.id, id]);
  else if (!res.ok && res.code !== "timeout") await run("DELETE FROM wa_sent WHERE id = ?", [id]);
  return res;
}
/** Meta says one of them arrived, was read, or could not be delivered. */
export async function sentNews(id: unknown, status: string) {
  const col = ({ delivered: "delivered_at", read: "read_at", failed: "failed_at" } as Record<string, string>)[status];
  if (col && typeof id === "string" && /^[\w-]{16}$/.test(id)) await run(`UPDATE wa_sent SET ${col} = ? WHERE id = ? AND ${col} IS NULL`, [Date.now(), id]);
}
/** The person answered: noted on the message whose button was pressed, else on the last one they got. */
export async function noteReply(who: string, wamid: unknown, stop: boolean) {
  const col = stop ? "stop_at" : "talk_at", rows = await all<{ id: string; wamid: string | null }>("SELECT id, wamid FROM wa_sent WHERE who = ? AND sent_at > ? ORDER BY sent_at DESC", [who, Date.now() - 30 * DAY]);
  const r = rows.find((x) => x.wamid && x.wamid === wamid) ?? rows[0];
  if (r) await run(`UPDATE wa_sent SET ${col} = ? WHERE id = ? AND ${col} IS NULL`, [Date.now(), r.id]);
}

/** Bought on the page or in a chat, with any house. An open payment link is asked from Razorpay first. */
export async function bought(mobile: string) {
  for (const s of await all<{ order_id: string }>("SELECT s.order_id FROM wa_sales s JOIN house_leads l ON l.order_id = s.order_id JOIN orders o ON o.id = s.order_id WHERE l.mobile = ? AND o.status <> 'paid' AND s.created_at > ?", [mobile, Date.now() - 3 * DAY])) await confirmGharOrder(s.order_id);
  return Boolean(await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.mobile = ? AND o.product_slug = ? AND o.status = 'paid'", [mobile, GHAR_SLUG]));
}

/** Any paid order from the calculator, the small report too: the owner wants no offer sent to people who have bought. */
const paidAny = async (mobile: string) => Boolean(await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.mobile = ? AND o.status = 'paid' LIMIT 1", [mobile]));

type Chat = { q?: string; human?: number; heard?: number; sentAt?: number; nudged?: number; lead?: string; mobile?: string; work?: string };
async function chatOf(who: string): Promise<Chat> { try { return JSON.parse((await one<{ state: string }>("SELECT state FROM wa_chats WHERE who = ?", [who]))?.state ?? "{}"); } catch { return {}; } }
/** The question of the next day waits while a question of theirs is open, and 12 hours after the last word between us. Null = it may go. */
async function holdUntil(mobile: string, now: number): Promise<number | null> {
  const s = await chatOf(mobile), heard = s.heard ?? 0, open = Math.max(s.human ?? 0, s.q === "ask" ? heard + DAY : 0), t = Math.max(open, heard + 12 * HOUR, (s.nudged ?? 0) + 12 * HOUR);
  return t > now ? daytime(t) : null;
}

/** Token gone, not allowed, no payment method, number not registered, template not approved or not matching. */
const OURS = new Set(["10", "190", "200", "368", "131005", "131042", "131045", "133010", "132000", "132001", "132005", "132007", "132012", "132015", "132016", "131048"]);
let told = 0;
let restUntil = 0; // 131048 = too many people blocked or reported us: a pause, not another try every half minute
type Row = { mobile: string; lead_id: string; step: number; next_at: number; created_at: number };
export async function sendDue() {
  if (!followOn() || Date.now() < restUntil) return;
  let waiting = 0;
  for (const r of await all<Row>("SELECT mobile, lead_id, step, next_at, created_at FROM wa_chain WHERE ended IS NULL AND next_at <= ? ORDER BY next_at LIMIT 50", [Date.now()])) {
    const now = Date.now(), step = Number(r.step), end = (why: string) => run("UPDATE wa_chain SET ended = ?, next_at = NULL WHERE mobile = ? AND ended IS NULL", [why, r.mobile]);
    const lead = await one<{ answers: string; low: number; high: number; wa_line: string | null }>("SELECT answers, low, high, wa_line FROM house_leads WHERE id = ?", [r.lead_id]);
    if (!lead?.wa_line) { await end("no line"); continue; }
    if (!allowed(r.mobile)) { await end("test"); continue; } // WHATSAPP_ONLY is set
    if (step && !more()) { await end("one only"); continue; }
    if (!step && !FIRST[GHAR_PRICE]) { await run("UPDATE wa_chain SET next_at = ? WHERE mobile = ? AND step = 0", [now + HOUR, r.mobile]); console.error(`wa follow-up: no first message for the price ${GHAR_PRICE}`); continue; }
    if (await stopped(r.mobile)) { await end("stop"); continue; }
    if (await bought(r.mobile) || await paidAny(r.mobile)) { await end("bought"); continue; }
    // The owner has sent it by hand from the admin list, or opened it in the own WhatsApp (waHand.ts): nothing goes by itself after that.
    if (!step && ((await one("SELECT mobile FROM lead_calls WHERE mobile = ? AND own_at IS NOT NULL", [r.mobile])) || (await one("SELECT id FROM wa_sent WHERE mobile = ? AND step = 1 AND by_hand = 1 AND failed_at IS NULL AND sent_at > ?", [r.mobile, now - 90 * DAY])))) { await end("by hand"); continue; }
    // Switched off or broken for a while: a message that comes hours late only surprises people.
    if (now - Number(r.next_at) > (step ? DAY : 3 * HOUR)) { await end("late"); continue; }
    // A held-back one waits for the day as well. Whoever filled the form just now gets the first message at any hour.
    const held = Number(r.next_at) - Number(r.created_at) > firstWait() + MIN;
    if ((step || held) && daytime(now) !== now) { await run("UPDATE wa_chain SET next_at = ? WHERE mobile = ? AND step = ?", [daytime(now), r.mobile, step]); continue; }
    if (step) {
      if ((await chatOf(r.mobile)).work) { await end("answered"); continue; }
      const later = await holdUntil(r.mobile, now);
      if (later) { if (later > Number(r.created_at) + 7 * DAY) await end("late"); else await run("UPDATE wa_chain SET next_at = ? WHERE mobile = ? AND step = ?", [later, r.mobile, step]); continue; }
    }
    if (!step) {
      const free = await freeAt(held ? HELD : ALL);
      if (free > now) { await run("UPDATE wa_chain SET next_at = ? WHERE mobile = ? AND step = 0", [daytime(free + waiting++ * EVERY), r.mobile]); continue; }
    }
    const a = JSON.parse(lead.answers), hello = greeting(await nameOf(r.mobile));
    const say = (id: string): Out => step ? { template: "sk_work_ask", vars: [hello, plotLine(a)], replies: WORKS.map(([w]) => `work:${w}`) } : { template: FIRST[GHAR_PRICE], vars: [hello, homeLine(a), money(Number(lead.low), Number(lead.high))], end: id, replies: ["talk", "stop"] };
    // Claimed before it is sent, so nothing can go twice.
    const next = step || !more() ? null : daytime(now + lastWait());
    if (!(await run("UPDATE wa_chain SET step = ?, next_at = ?, ended = ? WHERE mobile = ? AND step = ? AND ended IS NULL", [step + 1, next, next ? null : "done", r.mobile, step])).changes) continue;
    const res = await sendKept(r.mobile, r.mobile, r.lead_id, step + 1, say);
    if (!res.ok && OURS.has(res.code ?? "")) {
      // Our account's fault, not this person's: put it back, tell the owner, try the rest later.
      await run("UPDATE wa_chain SET step = ?, next_at = ?, ended = NULL WHERE mobile = ?", [step, r.next_at, r.mobile]);
      if (res.code === "131048") restUntil = now + HOUR;
      if (now - told > 6 * HOUR) { told = now; await tellOwner("WhatsApp follow-up is stuck", `Meta refused our message with error ${res.code}. Look at the token, the payment method and the templates in WhatsApp Manager. Messages wait up to 3 hours, then they are dropped.`); }
      return;
    }
    if (!res.ok && res.code !== "timeout") await run("UPDATE wa_chain SET ended = ?, next_at = NULL WHERE mobile = ?", [`error ${res.code}`.slice(0, 20), r.mobile]);
  }
}

/** Message 3. WhatsApp lets us write freely for 24 hours after somebody's last word, so this one needs no template. */
export async function sendNudges() {
  const at = Date.now();
  if (!followOn() || !more() || daytime(at) !== at) return;
  for (const { who } of await all<{ who: string }>("SELECT who FROM wa_chats WHERE updated_at > ? AND updated_at <= ? ORDER BY updated_at LIMIT 500", [at - 23.5 * HOUR, at - nudgeWait()])) {
    const first = await chatOf(who);
    if (first.nudged || !first.lead || !allowed(who)) continue;
    await inTurn(who, async () => {
      const now = Date.now(), s = await chatOf(who), heard = s.heard ?? 0;
      if (s.nudged || s.work || !s.lead || !s.mobile || s.q === "ask" || (s.human ?? 0) > now || now - Math.max(heard, s.sentAt ?? 0) < nudgeWait() || now - heard > 23.5 * HOUR) return;
      if ((await stopped(who)) || (await stopped(s.mobile))) return;
      if (await bought(s.mobile)) { await run("UPDATE wa_chats SET state = ? WHERE who = ?", [JSON.stringify({ ...s, nudged: now }), who]); return; } // settled: Razorpay is not asked again every half minute
      const lead = await one<{ answers: string }>("SELECT answers FROM house_leads WHERE id = ?", [s.lead]);
      if (!lead) return;
      const hello = greeting(await nameOf(s.mobile)), a = JSON.parse(lead.answers);
      await run("UPDATE wa_chats SET state = ? WHERE who = ?", [JSON.stringify({ ...s, nudged: now }), who]); // before it is sent, so it cannot go twice
      await sendKept(who, s.mobile, s.lead, 3, (id) => ({ body: `नमस्ते ${hello}, क्या आपने देखा कि आपके ${plotLine(a)} घर में सरिया कितने किलो, सीमेंट कितनी बोरी और टाइल्स कितनी लगेंगी?\n\nयह गिनती पहले से हाथ में हो, तो ठेकेदार से बात करना और सामान मँगाना दोनों आसान रहता है। आपके घर का पूरा हिसाब ₹${GHAR_PRICE} की रिपोर्ट में मिल जाएगा।`, link: `₹${GHAR_PRICE} में रिपोर्ट`, url: payUrl(id), footer: "संदेश बंद करने के लिए STOP लिखिए" }));
    });
  }
}

export async function tick() {
  const g = globalThis as any;
  if (g.__waBusy) return; g.__waBusy = true;
  try {
    await catchUpOnce(); await sendDue(); await sendNudges(); await lookAtSales();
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
