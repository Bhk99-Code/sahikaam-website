import "server-only";
import crypto from "crypto";
import { one, run } from "./db";

/**
 * WhatsApp through Meta's own Cloud API. Off until WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and WHATSAPP_APP_SECRET are set.
 *   WHATSAPP_CHAT=1      answers people who write to us (lib/ghar/waChat.ts)
 *   WHATSAPP_FOLLOWUP=1  the two messages to people who gave their number under the WhatsApp line and did not buy (lib/ghar/waFollow.ts)
 *   WHATSAPP_FIRST_MINUTES=5, WHATSAPP_LAST_HOURS=24   when those two go
 *   WHATSAPP_ONLY=+91…   while testing: nobody but these numbers gets anything (comma separated)
 *   WHATSAPP_FORWARD_URL a second place that gets Meta's notices as they came, e.g. the dashboard's inbox
 * Meta's error text can repeat a token or a number, so only error numbers are logged.
 */
const API = "https://graph.facebook.com/v26.0";
const env = (k: string) => (process.env[k] || "").trim();
export const waReady = () => Boolean(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_ID") && env("WHATSAPP_APP_SECRET"));
export const chatOn = () => waReady() && env("WHATSAPP_CHAT") === "1";
export const followOn = () => waReady() && env("WHATSAPP_FOLLOWUP") === "1";
/** Only the numbers in WHATSAPP_ONLY get anything. */
export const testing = () => Boolean(env("WHATSAPP_ONLY"));
export const allowed = (who: string) => { const l = env("WHATSAPP_ONLY"); return !l || l.split(",").map((s) => s.trim()).includes(who); };

/** While testing also whoever the owner wrote to by hand (lib/ghar/waHand.ts): they must be able to answer, to stop, and to get what they paid for. Nothing goes to them by itself. */
export const reachable = async (who: string) => allowed(who) || Boolean(await one("SELECT id FROM wa_sent WHERE who = ? AND by_hand = 1 AND failed_at IS NULL LIMIT 1", [who]));

/** Meta asks for this word once, when the address is registered. Made from APP_SECRET, so nobody has to keep it. */
export const verifyWord = () => crypto.createHmac("sha256", env("APP_SECRET") || "local").update("whatsapp-verify").digest("hex").slice(0, 32);

export function signedByMeta(raw: string, header: string | null) {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !header) return false;
  const a = Buffer.from("sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex")), b = Buffer.from(header);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** What our code says; toMeta() puts it in Meta's shape and inside Meta's limits. */
export type Out =
  | { text: string }
  | { body: string; buttons: [id: string, title: string][]; footer?: string }
  | { body: string; open: string; rows: [id: string, title: string, more?: string][]; footer?: string }
  | { body: string; link: string; url: string; footer?: string }
  | { file: string; name: string; caption?: string } // file = Meta's media id
  | { template: string; vars: string[]; file?: { id: string; name: string }; end?: string; replies: string[] }; // end = the end of its link button's address, which stands first; replies = what each other button brings back

const cut = (s: string, n: number) => { const c = [...s]; return c.length > n ? c.slice(0, n - 1).join("") + "…" : s; };

export function toMeta(o: Out): Record<string, unknown> {
  const inter = (type: string, action: unknown, b: { body: string; footer?: string }) => ({ type: "interactive", interactive: { type, body: { text: b.body }, ...(b.footer ? { footer: { text: cut(b.footer, 60) } } : {}), action } });
  if ("text" in o) return { type: "text", text: { body: o.text, preview_url: false } };
  if ("buttons" in o) return inter("button", { buttons: o.buttons.slice(0, 3).map(([id, t]) => ({ type: "reply", reply: { id, title: cut(t, 20) } })) }, o);
  if ("rows" in o) return inter("list", { button: cut(o.open, 20), sections: [{ rows: o.rows.slice(0, 10).map(([id, t, d]) => ({ id, title: cut(t, 24), ...(d ? { description: cut(d, 72) } : {}) })) }] }, o);
  if ("link" in o) return inter("cta_url", { name: "cta_url", parameters: { display_text: cut(o.link, 20), url: o.url } }, o);
  if (!("template" in o)) return { type: "document", document: { id: o.file, filename: o.name, ...(o.caption ? { caption: o.caption } : {}) } };
  const components: unknown[] = [
    ...(o.file ? [{ type: "header", parameters: [{ type: "document", document: { id: o.file.id, filename: o.file.name } }] }] : []),
    ...(o.vars.length ? [{ type: "body", parameters: o.vars.map((text) => ({ type: "text", text })) }] : []),
    ...(o.end ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: o.end }] }] : []),
    ...o.replies.map((payload, i) => ({ type: "button", sub_type: "quick_reply", index: String(i + (o.end ? 1 : 0)), parameters: [{ type: "payload", payload }] })),
  ];
  return { type: "template", template: { name: o.template, language: { code: "hi" }, components } };
}

/** who = "+91…" or, for someone who hides the number, WhatsApp's own id for them ("IN.123…"). A timeout is not tried again: it may have gone. mark = comes back with Meta's notices about this message. */
export async function waSend(who: string, o: Out, mark?: string): Promise<{ ok: boolean; code?: string; id?: string }> {
  if (!waReady() || !(await reachable(who))) return { ok: false, code: "off" };
  const body = JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...(who.startsWith("+") ? { to: who } : { recipient: who }), ...(mark ? { biz_opaque_callback_data: mark } : {}), ...toMeta(o) });
  let code = "";
  for (const ms of [0, 2_000, 8_000]) {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    try {
      const res = await fetch(`${API}/${env("WHATSAPP_PHONE_ID")}/messages`, { method: "POST", headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" }, body, cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (res.ok) return { ok: true, id: String((await res.json().catch(() => null))?.messages?.[0]?.id ?? "").slice(0, 191) || undefined };
      code = String((await res.json().catch(() => null))?.error?.code ?? res.status).replace(/\D/g, "");
      console.error(`whatsapp not sent: http ${res.status} code ${code}`);
      if (res.status !== 429 && res.status < 500 && !["4", "80007", "130429", "131056"].includes(code)) break;
    } catch { console.error("whatsapp: no answer"); return { ok: false, code: "timeout" }; }
  }
  return { ok: false, code };
}

/** Puts a PDF with Meta and gives back its id. Null when it did not work. */
export async function waUpload(pdf: ArrayBuffer | Buffer, name: string): Promise<string | null> {
  if (!waReady()) return null;
  const form = new FormData();
  form.set("messaging_product", "whatsapp"); form.set("type", "application/pdf");
  form.set("file", new Blob([new Uint8Array(pdf as ArrayBuffer)], { type: "application/pdf" }), name);
  try {
    const res = await fetch(`${API}/${env("WHATSAPP_PHONE_ID")}/media`, { method: "POST", headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` }, body: form, signal: AbortSignal.timeout(60_000) });
    if (res.ok) return String((await res.json()).id || "") || null;
    console.error(`whatsapp upload: http ${res.status}`);
  } catch { console.error("whatsapp upload: no answer"); }
  return null;
}

/** What Meta says about a template of ours: APPROVED, PENDING, REJECTED, PAUSED ... "" = no answer. Asked again after a minute, an approved one after ten. */
const states: Map<string, { s: string; until: number }> = ((globalThis as any).__waStates ??= new Map());
export async function templateState(name: string): Promise<string> {
  const had = states.get(name);
  if (had && had.until > Date.now()) return had.s;
  if (!waReady()) return "";
  let s = "";
  try {
    // The number of the WhatsApp account is no secret; it stands in the address bar of WhatsApp Manager.
    const res = await fetch(`${API}/${env("WHATSAPP_ACCOUNT_ID") || "2232781567355399"}/message_templates?name=${name}&fields=name,status,language`, { headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` }, cache: "no-store", signal: AbortSignal.timeout(6_000) });
    if (res.ok) s = String(((await res.json()).data ?? []).find((t: any) => t.name === name && t.language === "hi")?.status ?? "PENDING");
    else console.error(`whatsapp template: http ${res.status}`);
  } catch { console.error("whatsapp template: no answer"); }
  states.set(name, { s, until: Date.now() + (s === "APPROVED" ? 600_000 : 60_000) });
  return s;
}

/** Our own number as digits, for wa.me links. Asked from Meta once. */
let ours = "";
export async function ourNumber(): Promise<string> {
  if (ours || !waReady()) return ours;
  try {
    const res = await fetch(`${API}/${env("WHATSAPP_PHONE_ID")}?fields=display_phone_number`, { headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` }, cache: "no-store", signal: AbortSignal.timeout(6_000) });
    if (res.ok) ours = String((await res.json()).display_phone_number ?? "").replace(/\D/g, "");
  } catch { console.error("whatsapp number: no answer"); }
  return ours;
}

/** The dashboard's inbox shows only written words, so a pressed button is passed on as its words, signed again with the same key. Everything else stays as it came. */
function readable(raw: string): string | null {
  if (!raw.includes('"button"') && !raw.includes('"interactive"')) return null;
  try {
    const b = JSON.parse(raw); let n = 0;
    for (const c of (b.entry ?? []).flatMap((e: any) => e.changes ?? [])) for (const m of c.value?.messages ?? []) {
      const w = m.type === "button" ? m.button?.text : m.type === "interactive" ? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title : null;
      if (w) { m.type = "text"; m.text = { body: `[बटन दबाया] ${w}` }; n++; }
    }
    return n ? JSON.stringify(b) : null;
  } catch { return null; }
}
/** Meta's notice, passed on with its signature. It must never slow down or break our own work. */
export function forward(raw: string, signature: string | null) {
  const url = env("WHATSAPP_FORWARD_URL");
  if (!url || !signature) return;
  const words = readable(raw);
  if (words) { raw = words; signature = "sha256=" + crypto.createHmac("sha256", env("WHATSAPP_APP_SECRET")).update(raw).digest("hex"); }
  void fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-hub-signature-256": signature }, body: raw, signal: AbortSignal.timeout(10_000) }).then((r) => { if (!r.ok) console.error("whatsapp forward", r.status); }, () => console.error("whatsapp forward: no answer"));
}

/** One person's messages and forms one after the other, also when two come at once. */
const line: Map<string, Promise<unknown>> = ((globalThis as any).__waLine ??= new Map());
export function inTurn<R>(who: string, job: () => Promise<R>): Promise<R> {
  const p = (line.get(who) ?? Promise.resolve()).catch(() => {}).then(job);
  line.set(who, p); void p.catch(() => {}).finally(() => { if (line.get(who) === p) line.delete(who); });
  return p;
}

/** Meta may bring the same message again for up to 7 days. True only the first time. */
export async function firstTime(id: string) {
  const key = crypto.createHash("sha256").update(id).digest("hex");
  if (await one("SELECT id FROM wa_seen WHERE id = ?", [key])) return false;
  try { await run("INSERT INTO wa_seen (id, seen_at) VALUES (?, ?)", [key, Date.now()]); return true; }
  catch { return false; } // the same message on another thread got there first
}
export const forgetSeen = (id: string) => run("DELETE FROM wa_seen WHERE id = ?", [crypto.createHash("sha256").update(id).digest("hex")]);

const STOP = new Set(["stop", "stop please", "unsubscribe", "stop it", "band", "band karo", "band kar do", "band kijiye", "बंद", "बंद करो", "बंद करें", "बंद कर दो", "बंद करिए", "बंद कीजिए", "संदेश बंद करें", "संदेश बंद करो", "मैसेज बंद करो", "मैसेज मत भेजो", "मत भेजो", "message band karo", "msg band karo", "mat bhejo", "रोको", "स्टॉप"]);
/** These mean stop too, but not when they answer a question of ours ("कितनी कार?" "नहीं चाहिए"). */
const NO = new Set(["नहीं चाहिए", "nahi chahiye", "nahin chahiye", "not interested"]);
export const isStop = (t: string, asked = false) => { const w = t.normalize("NFC").toLowerCase().replace(/[.!।,"'*_]/g, " ").replace(/\s+/g, " ").trim(); return STOP.has(w) || (!asked && NO.has(w)); };

/** The block list. A stop holds for the number for good: we never write first to it again, whatever form is filled later. */
export async function stopFor(who: string) {
  await run("INSERT INTO wa_stops (who, stopped_at) VALUES (?, ?)", [who, Date.now()]).catch(() => {});
  await run("UPDATE wa_chain SET ended = 'stop', next_at = NULL WHERE mobile = ? AND ended IS NULL", [who]);
}
export const stopped = async (who: string) => Boolean(await one("SELECT who FROM wa_stops WHERE who = ?", [who]));
