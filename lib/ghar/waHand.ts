import "server-only";
import crypto from "crypto";
import { all, one, run } from "@/lib/db";
import { followOn, inTurn, stopFor, stopped, templateState, waSend } from "@/lib/whatsapp";
import { GHAR_PRICE } from "./server";
import { bought } from "./waFollow";
import { greeting, nameOf } from "./waName";
import { homeLine, money, OFFER_PRICE, OFFER_TEMPLATE } from "./waWords";

/**
 * The ₹199 offer sent by the owner's own press in the admin list, one person at a time. Two ways:
 *   from SahiKaam's number: the approved template, also while WHATSAPP_ONLY is set. Needs the person's okay: the WhatsApp line under the
 *     number on the form, or a yes on the phone that the owner has noted (Meta's rule). It counts as message 1, so the automatic one stays away.
 *   from the owner's own WhatsApp: only opens it with the text written. Whether it was sent we cannot see.
 * Buyers and people who said no get neither, and nothing opens while the site charges another price. All of it is checked here on the server again.
 */
export type Hand = {
  /** The first message, whoever sent it: us by ourselves or the owner's press. */
  sent: { at: number; state: "sent" | "delivered" | "read" | "failed" | "unsure" } | null;
  own: number | null; yes: number | null; no: number | null;
  /** Why the SahiKaam button / the own-phone button is closed. Null = open. */
  shut: string | null; ownShut: string | null; needYes: boolean; stopped: boolean;
};
const offerOn = Number(GHAR_PRICE) === OFFER_PRICE;
const PAID = "रिपोर्ट ले चुके हैं";

export async function handStates(mobiles: string[]): Promise<Map<string, Hand>> {
  const out = new Map<string, Hand>(), list = [...new Set(mobiles.filter(Boolean))];
  if (!list.length) return out;
  const spots = list.map(() => "?").join(", "), set = async (sql: string) => new Set((await all<{ m: string }>(sql, list)).map((r) => r.m));
  const [paid, line, stops, calls, sent, tpl] = await Promise.all([
    set(`SELECT DISTINCT l.mobile AS m FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE o.status = 'paid' AND l.mobile IN (${spots})`),
    set(`SELECT DISTINCT mobile AS m FROM house_leads WHERE wa_line IS NOT NULL AND mobile IN (${spots})`),
    set(`SELECT who AS m FROM wa_stops WHERE who IN (${spots})`),
    all<any>(`SELECT mobile, yes_at, no_at, own_at FROM lead_calls WHERE mobile IN (${spots})`, list),
    all<any>(`SELECT mobile, wamid, sent_at, delivered_at, read_at, failed_at FROM wa_sent WHERE step = 1 AND mobile IN (${spots}) ORDER BY sent_at`, list),
    offerOn && followOn() ? templateState(OFFER_TEMPLATE) : Promise.resolve(""),
  ]);
  const t = (v: unknown) => (v == null ? null : Number(v)), call = new Map(calls.map((r) => [r.mobile, r])), last = new Map(sent.map((r) => [r.mobile, r]));
  for (const m of list) {
    const c = call.get(m), s = last.get(m), yes = t(c?.yes_at), no = t(c?.no_at), isStop = stops.has(m), needYes = !line.has(m) && !yes;
    const state = !s ? null : s.read_at ? "read" : s.delivered_at ? "delivered" : s.failed_at ? "failed" : s.wamid ? "sent" : "unsure";
    const never = paid.has(m) ? PAID : isStop ? (no ? "फ़ोन पर मना किया है" : "मैसेज बंद करवा चुके हैं") : !offerOn ? `साइट पर ₹${OFFER_PRICE} लगने के बाद खुलेगा` : null;
    out.set(m, {
      sent: s ? { at: Number(s.sent_at), state: state! } : null, own: t(c?.own_at), yes, no: isStop ? no : null, needYes, stopped: isStop, ownShut: never,
      shut: never ?? (s && state !== "failed" ? "पहला मैसेज जा चुका है" : !followOn() ? "WhatsApp अभी चालू नहीं है" : needYes ? "फ़ोन पर हाँ मिलने के बाद खुलेगा"
        : tpl === "APPROVED" ? null : tpl === "REJECTED" ? "Meta ने यह मैसेज पास नहीं किया" : tpl ? "Meta की मंज़ूरी बाकी है" : "Meta से मंज़ूरी का पता नहीं चला, पेज दोबारा खोलिए"),
    });
  }
  return out;
}

/** What Meta's error numbers mean for the owner. */
const WHY: Record<string, string> = { "131026": "इस नंबर पर WhatsApp नहीं मिला", "131049": "Meta ने अभी यह मैसेज रोका है, कल फिर कोशिश कीजिए", "131050": "इन्होंने WhatsApp में ऑफ़र वाले मैसेज बंद कर रखे हैं", "131042": "Meta में पेमेंट का तरीका देखिए" };

/** One press = one person. Never throws a second message after the first: everything about one number happens one after the other. */
export async function sendOffer(leadId: string): Promise<{ ok: true } | { error: string }> {
  const lead = await one<{ id: string; mobile: string; answers: string; low: number; high: number }>("SELECT id, mobile, answers, low, high FROM house_leads WHERE id = ?", [leadId]);
  if (!lead) return { error: "यह लीड नहीं मिली" };
  const who = lead.mobile;
  return inTurn(who, async () => {
    const s = (await handStates([who])).get(who)!;
    if (s.shut) return { error: s.shut };
    if (await bought(who)) return { error: PAID }; // asks Razorpay about a payment link still open
    // The automatic first message gives way. Had it been taken just now, it is on its way and ours stays here.
    const c = await one<{ step: number; next_at: number | null; ended: string | null }>("SELECT step, next_at, ended FROM wa_chain WHERE mobile = ?", [who]);
    const held = Boolean((await run("UPDATE wa_chain SET ended = 'by hand', next_at = NULL WHERE mobile = ? AND step = 0 AND ended IS NULL", [who])).changes);
    const auto = await one<{ step: number; ended: string | null }>("SELECT step, ended FROM wa_chain WHERE mobile = ?", [who]);
    if (auto && Number(auto.step) > 0 && !auto.ended?.startsWith("error")) return { error: "यह मैसेज अपने आप जा रहा है" };
    const id = crypto.randomBytes(12).toString("base64url"), a = JSON.parse(lead.answers);
    await run("INSERT INTO wa_sent (id, who, mobile, lead_id, step, sent_at, by_hand) VALUES (?, ?, ?, ?, 1, ?, 1)", [id, who, who, lead.id, Date.now()]);
    const res = await waSend(who, { template: OFFER_TEMPLATE, vars: [greeting(await nameOf(who)), homeLine(a), money(Number(lead.low), Number(lead.high))], end: id, replies: ["talk", "stop"] }, id);
    if (res.id) await run("UPDATE wa_sent SET wamid = ? WHERE id = ?", [res.id, id]);
    if (res.ok) return { ok: true as const };
    if (res.code === "timeout") return { error: "WhatsApp से जवाब नहीं आया। मैसेज शायद चला गया हो, इसलिए दोबारा नहीं भेजेंगे।" };
    await run("UPDATE wa_sent SET failed_at = ? WHERE id = ?", [Date.now(), id]);
    if (held) await run("UPDATE wa_chain SET ended = NULL, next_at = ? WHERE mobile = ? AND ended = 'by hand'", [c?.next_at ?? Date.now(), who]);
    return { error: `नहीं गया: ${WHY[res.code ?? ""] ?? `Meta ने मना किया, कोड ${res.code}`}` };
  });
}

/** What the owner notes about one number: a yes or a no on the phone, that the own WhatsApp was opened, or that the note was wrong. */
export async function noteHand(mobile: string, what: "yes" | "no" | "undo" | "own"): Promise<{ ok: true } | { error: string }> {
  if (!(await one("SELECT id FROM house_leads WHERE mobile = ? LIMIT 1", [mobile]))) return { error: "यह नंबर नहीं मिला" };
  if (!(await one("SELECT mobile FROM lead_calls WHERE mobile = ?", [mobile]))) await run("INSERT INTO lead_calls (mobile) VALUES (?)", [mobile]).catch(() => {});
  const now = Date.now(), at = async () => (await one<{ t: number }>("SELECT stopped_at AS t FROM wa_stops WHERE who = ?", [mobile]))?.t ?? null;
  if (what === "own") await run("UPDATE lead_calls SET own_at = ? WHERE mobile = ?", [now, mobile]);
  else if (what === "yes") {
    if (await stopped(mobile)) return { error: "ये मैसेज बंद करवा चुके हैं" };
    await run("UPDATE lead_calls SET yes_at = ? WHERE mobile = ?", [now, mobile]);
  } else if (what === "no") {
    const had = await stopped(mobile);
    await stopFor(mobile); // the same block list as STOP: every automatic message obeys it too
    await run("UPDATE lead_calls SET yes_at = NULL, no_at = ? WHERE mobile = ?", [had ? now : (await at()) ?? now, mobile]);
  } else {
    // Only the owner's own note can be taken back. A STOP written by the person stays.
    const no = (await one<{ no_at: number | null }>("SELECT no_at FROM lead_calls WHERE mobile = ?", [mobile]))?.no_at, t = await at();
    if (t != null) { if (no == null || Number(no) !== Number(t)) return { error: "इन्होंने खुद मैसेज बंद करवाए हैं, यह नहीं बदलेगा" }; await run("DELETE FROM wa_stops WHERE who = ? AND stopped_at = ?", [mobile, t]); }
    await run("UPDATE lead_calls SET yes_at = NULL, no_at = NULL WHERE mobile = ?", [mobile]);
  }
  return { ok: true };
}
