import "server-only";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { normalizePhone } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { SITE_URL } from "@/lib/env";
import { hit } from "@/lib/rateLimit";
import { inTurn, type Out, waSend, waUpload } from "@/lib/whatsapp";
import { cityLabel, CITY, findCity, loadTowns, nearestCity } from "../../public/ghar/cities.js";
import { POPULAR, STATES, T } from "../../public/ghar/words.js";
import { confirmGharOrder } from "./confirm";
import { quoteFor } from "./quote.js";
import { type Answers, cleanAnswers, FULL_PAGES, GHAR_PRICE, GHAR_SLUG, ownSample, rules, saveLead, toPdf } from "./server";
import { bought, payUrl } from "./waFollow";
import { cleanName, nameOf } from "./waName";
import { lastSale, lastSaleOf, lookNow, papers, rename, restOf, sendAgain, sendReport, startSale, tellOwner, wakeSales } from "./waSale";
import { count, floorName, homeLine, houseLine, money, plot, storeys, tidy, type Work, workOf, WORKS, workSays } from "./waWords";

/**
 * The house budget inside a WhatsApp chat, then the full report with a payment link.
 * A button opens one page with every question on it (app/ghar-chat); sent off, the budget comes into the chat. Who would rather write gets three
 * questions here: city, plot, bedrooms. Whoever filled the form on the site is asked nothing again: their house is taken from there. Buttons and lists bring back an id like "floors:2"; an old one pressed later simply changes that answer.
 */
type Key = "city" | "plot" | "floors" | "beds" | "cars" | "size" | "balconies" | "extra" | "wall";
type State = { a: Partial<Answers>; q?: Key | "mobile" | "rname" | "ask" | "work"; lead?: string; mobile?: string; miss?: number; human?: number; form?: { id: string; at: number }; heard?: number; ours?: string; sentAt?: number; sum?: { money: string; house: string }; pname?: string; order?: string; renamed?: string; nudged?: number; work?: Work; shown?: number }; // heard = their last word, ours = our own number, pname = the name on their WhatsApp, order = whose report gets a new name, nudged = when message 3 went, work = how the building work is done, shown = when they got sample pages of their own report
export type In = { id?: string; text?: string; loc?: { lat: number; lon: number }; other?: boolean; name?: string };

const ORDER: Key[] = ["city", "plot", "beds"];
/** Not asked of those who write; floors 0 = worked out from plot and rooms. The budget names them all, and "जवाब बदलिए" changes them. */
const START = { floors: 0, cars: 1, size: 1, balconies: 1, extra: 1, wall: 1, extras: [] as string[] };
/** What the page shows before anything is chosen, the same as the form on the site. */
const PAGE = { ...START, floors: 2, beds: 3, city: "", w: 0, l: 0 };
const hi = (w: [string, string]) => w[0];
const no = (n: number, one: string) => (n ? `${n} ${one}` : "नहीं");
const TALK: [string, string] = ["talk", "एक सवाल है"];
const has = (a: Partial<Answers>, k: Key) => (k === "plot" ? a.w != null && a.l != null : (a as any)[k] != null);
const cityHi = (c: string, short = false) => cityLabel(c, "hi", short);

function question(k: Key, n = 0): Out {
  const at = n ? `${n}/3. ` : "", rows = (l: [number, string, string?][]) => l.map(([v, t, d]) => [`${k}:${v}`, t, d] as [string, string, string?]);
  const nums = (from: number, to: number, w: string) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, no(from + i, w)] as [number, string]);
  if (k === "city") return { body: `${at}घर किस शहर में बनेगा?\n\nशहर का नाम लिखिए, या नीचे से चुनिए।`, open: "शहर चुनिए", rows: POPULAR.map(([c]) => [`city:${c}`, cityHi(c, true)]) };
  if (k === "plot") return { body: `${at}प्लॉट कितना बड़ा है?\n\nचौड़ाई और लंबाई फुट में लिखिए, जैसे 30x50।`, open: "साइज़ चुनिए", rows: [[20, 40], [20, 50], [25, 50], [30, 40], [30, 50], [30, 60], [40, 60]].map(([w, l]) => [`plot:${w}x${l}`, `${w}×${l} फुट`, `${(w * l).toLocaleString("en-IN")} sqft`]) };
  if (k === "floors") return { body: `${at}कितनी मंज़िल का घर?`, open: "मंज़िल चुनिए", rows: rows([[1, "G", "सिर्फ़ ग्राउंड फ़्लोर"], [2, "G+1", "ग्राउंड और एक मंज़िल"], [3, "G+2", "ग्राउंड और दो मंज़िल"], [4, "G+3", "ग्राउंड और तीन मंज़िल"], [0, "आप बताइए", "प्लॉट और कमरे देखकर हम तय करेंगे"]]) };
  if (k === "beds") return { body: `${at}कितने बेडरूम चाहिए?\n\nहर बेडरूम के साथ एक बाथरूम गिनेंगे।`, open: "बेडरूम चुनिए", rows: rows(nums(1, 5, "बेडरूम")) };
  if (k === "cars") return { body: `${at}कितनी कार की पार्किंग?`, open: "पार्किंग चुनिए", rows: rows(nums(0, 3, "कार")) };
  if (k === "balconies") return { body: "कितनी बालकनी चाहिए?", open: "बालकनी चुनिए", rows: rows(nums(0, 3, "बालकनी")) };
  if (k === "extra") return { body: "बेडरूम वाले बाथरूम के अलावा कितने बाथरूम?", open: "बाथरूम चुनिए", rows: rows(nums(0, 3, "बाथरूम")) };
  if (k === "wall") return { body: "बाउंड्री वॉल कितनी तरफ़?", open: "वॉल चुनिए", rows: rows((T.walls as [string, string][]).map((w, i) => [i, hi(w)])) };
  const o = rules().rooms;
  return { body: `${at}कमरे कितने बड़े चाहिए?`, open: "साइज़ चुनिए", rows: rows((T.sizes as [string, string][]).map((s, i) => [i, hi(s), `${o.bed.options[i].join("×")} और ${o.master.options[i].join("×")} फुट`])) };
}

const AGAIN: Record<Key, string> = {
  city: "यह शहर नहीं मिला। पास के बड़े शहर का नाम लिखिए।", plot: "साइज़ समझ नहीं आया। चौड़ाई और लंबाई ऐसे लिखिए: 30x50", floors: "नीचे से मंज़िल चुनिए, या G+1 जैसा लिखिए।",
  beds: "1 से 5 तक बेडरूम की गिनती लिखिए।", cars: "0 से 3 तक कार की गिनती लिखिए।", size: "नीचे से कमरों का साइज़ चुनिए।", balconies: "0 से 3 तक गिनती लिखिए।", extra: "0 से 3 तक गिनती लिखिए।", wall: "नीचे से चुनिए।",
};
const RANGE: Partial<Record<Key, [number, number]>> = { floors: [0, 4], beds: [1, 5], cars: [0, 3], size: [0, 3], balconies: [0, 3], extra: [0, 3], wall: [0, 4] };

let towns = false;
function cities(text: string) {
  if (!towns) { loadTowns(JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "ghar", "towns.json"), "utf8"))); towns = true; }
  const t = text.replace(/[.!?।]/g, " ").trim(), tries = [t, t.split(",")[0], ...t.split(/[\s,]+/).filter((w) => w.length > 2)], top = POPULAR.map((p) => p[0]);
  for (const x of tries) { const l = findCity(x, STATES, top, 10); if (l.length && l[0].r < 3) return l; }
  return findCity(t, STATES, top, 10);
}

/** Puts one answer in. Gives back what to say when it could not be used, or a remark to go with the next question. */
function take(s: State, k: Key, i: In, picked?: string): { bad?: Out; note?: string } {
  const t = picked ?? i.text ?? "", again = (w = AGAIN[k]): { bad: Out } => ({ bad: { ...question(k), body: w } as Out });
  if (k === "city") {
    if (picked) { if (!CITY.some((c) => c.name === picked)) return again(); s.a.city = picked; return {}; }
    if (i.loc) { const n = nearestCity(i.loc.lat, i.loc.lon); if (n.km > 200) return again(); s.a.city = n.city.name; return { note: `आपकी लोकेशन के पास ${cityHi(n.city.name, true)} के रेट लगाएँगे।` }; }
    const l = cities(t); if (!l.length) return again();
    const near = (h: (typeof l)[0]) => (h.town ? hi(T.c_near(h.town, cityHi(h.city.name, true))) : undefined);
    if (l[0].r < 1 && (l.length === 1 || l[1].r >= 1 || l[1].city === l[0].city)) { s.a.city = l[0].city.name; return { note: near(l[0]) }; }
    const seen = new Set<string>(), rows = l.filter((h) => !seen.has(h.city.name) && seen.add(h.city.name)).map((h) => [`city:${h.city.name}`, cityHi(h.city.name, true), h.town ? `${h.town} के पास, ${h.city.state}` : h.city.state] as [string, string, string]);
    if (rows.length === 1 && l[0].r <= 1.5) { s.a.city = l[0].city.name; return { note: near(l[0]) }; }
    return { bad: { body: "इनमें से कौन सा शहर? नीचे से चुनिए, या पूरा नाम लिखिए।", open: "शहर चुनिए", rows } };
  }
  if (k === "plot") {
    const p = plot(t); if (!p) return again();
    if ("area" in p) return again(`${p.area.toLocaleString("en-IN")} sqft लिख लिया, पर हिसाब के लिए चौड़ाई और लंबाई भी चाहिए। ऐसे लिखिए: 30x50`);
    if ([p.w, p.l].some((v) => v < 10 || v > 200)) return again(hi(T.e_plot)); if (p.w * p.l < 200) return again(hi(T.e_small));
    s.a.w = p.w; s.a.l = p.l; return {};
  }
  let v: number | null;
  if (picked) v = Number(picked);
  else if (k === "floors") v = /बताइए|bata|decide/.test(tidy(t)) ? 0 : (storeys(t) ?? -1) || -1; // a typed 0 is not "you decide"
  else if (k === "size" || k === "wall") { const w = tidy(t), l = (k === "size" ? T.sizes : T.walls) as [string, string][]; v = l.findIndex((x) => x.some((y) => tidy(y) === w)); }
  else v = count(t);
  const [lo, up] = RANGE[k]!;
  if (v == null || !Number.isInteger(v) || v < lo || v > up) return again();
  (s.a as any)[k] = v; return {};
}

const START_WORDS = /बजट|budget|खर्च|kharch|estimate|\bcost\b|घर बन|ghar ban|नक्श|\bplot\b|प्लॉट|\d\s*bhk/i;
const PAY_WORDS = /पेमेंट|payment|\bpaid\b|पैसे (दे|भेज|कट)|pay kar|रिपोर्ट नहीं|report nahi|रिपोर्ट भेज/i;
const HI = /^(hi+|hello+|hey+|hii+|नमस्ते|नमस्कार|हाय|हेलो|हैलो|namaste|start|menu|राम राम|ram ram)[ .!]*$/i, ASK_WORDS = /^(सवाल|एक सवाल( है)?|sawal|question|बात करनी है|help|मदद)[ ?.!]*$/i;

/** The address of this chat's form. It stays the same for 90 days. */
async function formUrl(s: State, who: string) {
  if (!s.form || Date.now() - s.form.at > 90 * 24 * 3_600_000) {
    s.form = { id: crypto.randomBytes(18).toString("base64url"), at: Date.now() };
    await run("INSERT INTO wa_forms (id, who, made_at) VALUES (?, ?, ?)", [s.form.id, who, s.form.at]);
  }
  return `${SITE_URL}/ghar-chat/${s.form.id}`;
}
/** The house this number gave on the site, or in the chat. Null when there is none, or its full report is bought. */
async function known(s: State) {
  if (!s.mobile) return null;
  const l = await one<{ id: string; answers: string; low: number; high: number }>("SELECT id, answers, low, high FROM house_leads WHERE mobile = ? AND parent_id IS NULL AND (source IS NULL OR source <> 'again') AND created_at > ? ORDER BY created_at DESC LIMIT 1", [s.mobile, Date.now() - 180 * 24 * 3_600_000]);
  if (!l || (await one("SELECT o.id FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.mobile = ? AND l.answers = ? AND o.status = 'paid' AND o.product_slug = ?", [s.mobile, l.answers, GHAR_SLUG]))) return null;
  return { ...l, a: JSON.parse(l.answers) as Answers };
}
/** The first word. Whoever we know a house of sees its budget. Everybody else: the button opens the form, and a city written instead starts the three questions. */
async function hello(s: State, who: string): Promise<Out[]> {
  const l = await known(s);
  if (l) {
    s.a = l.a; s.lead = l.id; s.q = undefined; s.miss = 0;
    return [{ body: `नमस्ते, यह SahiKaam है। मैं अपने आप जवाब देने वाला सहायक हूँ।\n\n*आपके घर का बजट: ${money(Number(l.low), Number(l.high))}*\n${houseLine(l.a, cityHi(l.a.city, true))}\n\nसीमेंट, सरिया, टाइल्स से लेकर मज़दूरी तक, हर चीज़ की गिनती और खर्च ₹${GHAR_PRICE} की रिपोर्ट में है।\n\nयह बिना नक्शे का मोटा खर्च है, कोटेशन नहीं।`, buttons: MENU }];
  }
  s.a = {}; s.lead = undefined; s.q = "city"; s.miss = 0;
  return [{ body: 'नमस्ते, यह SahiKaam है। मैं अपने आप जवाब देने वाला सहायक हूँ।\n\nअपने घर का बजट देखिए। नीचे का बटन दबाकर सब एक साथ चुनिए, बजट इसी चैट में आएगा।\n\nलिखकर बताना हो तो अपने शहर का नाम यहीं लिखिए। कुछ पूछना हो तो "सवाल" लिखिए।', link: "घर की जानकारी भरिए", url: await formUrl(s, who), footer: "नंबर और जवाब हम रखते हैं: sahikaam.com/privacy" }];
}
const MENU: [string, string][] = [["report", `₹${GHAR_PRICE} की रिपोर्ट`], ["edit", "जवाब बदलिए"], TALK];

async function budget(s: State, who: string): Promise<Out[]> {
  const a = cleanAnswers({ ...START, ...s.a });
  if (!a) return hello(s, who);
  if (!s.mobile) { s.q = "mobile"; return [{ text: "बजट तैयार है। देखने के लिए अपना 10 अंक का मोबाइल नंबर लिखिए।" }]; }
  const Q = quoteFor(rules(), a); s.q = undefined;
  if (!Q.ok) return [{ body: hi(T.e_fit), buttons: [["edit", "जवाब बदलिए"], TALK] }];
  s.lead = crypto.randomUUID();
  await saveLead(s.lead, s.mobile, a, Q.low, Q.high, "hi", "whatsapp"); // no WhatsApp line was shown here, so this lead gets no follow-up
  const c = Q.changed, chg = c && hi(T.chg([c.floors != null && hi(T.c_floors(c.floors)), c.beds != null && hi(T.c_beds(c.beds)), c.cars != null && hi(T.c_cars(c.cars)), c.master && hi(T.c_rooms), c.tight && hi(T.c_tight), c.open != null && hi(T.c_open(Math.round(c.open * 100)))].filter(Boolean).join(", ")));
  const named = (T.ex as [string, [string, string]][]).filter(([k]) => a.extras.includes(k === "mod" ? "modLow" : k)).map(([, w]) => hi(w)).join(", "), cars = c?.cars ?? a.cars;
  const counted = [cars && `${cars} कार की पार्किंग`, !c?.master && `${hi(T.sizes[a.size])} कमरे`, Q.floors > 1 && a.balconies && `${a.balconies} बालकनी`, a.extra && `बेडरूम के अलावा ${a.extra} बाथरूम`, a.wall && !Q.noWall && `बाउंड्री वॉल ${hi(T.walls[a.wall])}`, named].filter(Boolean).join(", ");
  const line = houseLine({ ...a, floors: Q.floors, beds: Q.beds }, cityHi(a.city, true)); s.sum = { money: money(Q.low, Q.high), house: line };
  return [{ body: [`*आपके घर का बजट: ${money(Q.low, Q.high)}*`, `${line}\nकुल एरिया ${Math.round(Q.area).toLocaleString("en-IN")} sqft, सामान और मज़दूरी मिलाकर।`, chg, counted && `इसमें गिना है: ${counted}।`, "यह बिना नक्शे का मोटा खर्च है, कोटेशन नहीं।"].filter(Boolean).join("\n\n"), buttons: MENU }];
}

const edits = (a: Answers): Out => ({ body: "क्या बदलना है?", open: "बदलिए", rows: ([["city", "शहर", cityHi(a.city)], ["plot", "प्लॉट", `${a.w}×${a.l} फुट`], ["floors", "मंज़िल", floorName(a.floors)], ["beds", "बेडरूम", String(a.beds)], ["cars", "कार पार्किंग", no(a.cars, "कार")], ["size", "कमरों का साइज़", hi(T.sizes[a.size])], ["balconies", "बालकनी", no(a.balconies, "बालकनी")], ["extra", "अलग बाथरूम", no(a.extra, "बाथरूम")], ["wall", "बाउंड्री वॉल", hi(T.walls[a.wall])]] as [string, string, string][]).map(([k, t, d]) => [`edit:${k}`, t, d]) });

/** The link to pay. Nothing is asked before it: a missing name is no reason to stop, and the report can get another name after payment. */
async function pay(s: State, who: string): Promise<Out[]> {
  s.q = undefined;
  if (!s.lead || !s.mobile) return hello(s, who);
  if (!(await hit(`wa-pay:${who}`.slice(0, 190), 10, 24 * 3_600_000))) return [{ body: "आज कई लिंक बन चुके हैं। सवाल हो तो नीचे बटन दबाइए।", buttons: [TALK] }];
  let r: Awaited<ReturnType<typeof startSale>> = null;
  try { r = await startSale(who, s.mobile, s.lead, (await nameOf(s.mobile)) ?? s.pname ?? null); } catch (e: any) { console.error("wa pay", e?.message); }
  if (!r) return [{ body: "पेमेंट का लिंक अभी नहीं बन पाया। थोड़ी देर बाद फिर कोशिश कीजिए।", buttons: [["report", "फिर कोशिश कीजिए"], TALK] }];
  if ("paid" in r) { const o = await sendAgain(who, r.paid); return o ? [o] : hello(s, who); }
  const p = papers().map((d) => d.hi).join(", ");
  return [{ body: `₹${GHAR_PRICE} की रिपोर्ट में आपके इसी घर का पूरा हिसाब है: सीमेंट, सरिया, ईंट, टाइल, बिजली और प्लंबिंग की हर चीज़ की गिनती, रेट और रकम। सामान और मज़दूरी अलग-अलग।${p ? `\n\nसाथ में: ${p}।` : ""}\n\nपेमेंट यहाँ कीजिए। UPI, कार्ड, सब चलेगा। पेमेंट होते ही रिपोर्ट इसी चैट में आ जाएगी। न आए तो "पेमेंट हो गया" लिखिए।`, link: `₹${GHAR_PRICE} पेमेंट करें`, url: r.url, footer: "पेमेंट Razorpay पर होगा" }];
}

/** One of the three answers: kept with the house, for the owner's list, and answered with the button for this house's payment. */
async function work(s: State, who: string, w: Work): Promise<Out[]> {
  s.q = undefined; s.work = w;
  const m = await one<{ id: string; lead_id: string }>("SELECT id, lead_id FROM wa_sent WHERE who = ? AND step = 2 ORDER BY sent_at DESC LIMIT 1", [who]);
  if (!m) { const l = await known(s); if (l) { s.a = l.a; s.lead = l.id; } return s.lead ? [{ text: workSays(w, GHAR_PRICE) }, ...(await pay(s, who))] : hello(s, who); }
  s.lead = m.lead_id;
  const l = await one<{ answers: string }>("SELECT answers FROM house_leads WHERE id = ?", [m.lead_id]); if (l) s.a = JSON.parse(l.answers);
  await run("UPDATE house_leads SET work = ? WHERE id = ?", [w, m.lead_id]);
  return [{ body: workSays(w, GHAR_PRICE), link: `₹${GHAR_PRICE} में रिपोर्ट`, url: payUrl(m.id), footer: "पेमेंट होते ही रिपोर्ट यहीं मिलेगी" }];
}

/** One message in, our answers out. The state is changed in place. */
export async function answer(s: State, who: string, i: In): Promise<Out[]> {
  const id = i.id ?? "", text = (i.text ?? "").trim(), now = Date.now();
  const [k, v] = id.includes(":") ? [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)] : [id, ""];
  if (k === "talk" || (!id && s.q !== "ask" && s.q !== "rname" && ASK_WORDS.test(text))) { s.q = "ask"; s.human = undefined; return [{ text: "अपना सवाल यहीं लिखिए। SahiKaam की टीम जवाब देगी।" }]; }
  if (s.q === "ask" && !id) {
    if (!text && !i.other) return [];
    s.q = undefined; s.human = now + 48 * 3_600_000;
    await tellOwner("WhatsApp: a customer has a question", `From: ${s.mobile ?? "number hidden"}${i.name ? ` (${i.name})` : ""}\n\n${text.slice(0, 1500) || "(a voice note or a picture, see WhatsApp)"}\n\nAnswer it in the dashboard's WhatsApp inbox within 24 hours.`);
    return [{ text: 'सवाल मिल गया। जवाब इसी चैट में आएगा।\n\nघर का बजट देखना हो तो "बजट" लिखिए।' }];
  }
  if (!id && PAY_WORDS.test(text)) {
    const sale = await lastSale(who);
    if (sale) {
      if (await confirmGharOrder(sale.order_id)) { const o = sale.sent_at ? await sendAgain(who, sale.order_id) : await restOf(sale); if (o) return [o]; return [{ text: "पेमेंट मिल गया है। रिपोर्ट भेज रहे हैं।" }]; }
      if (now < Number(sale.expires_at)) return [{ body: "पेमेंट अभी हमें नहीं दिखा। बैंक से आने में कुछ मिनट लग सकते हैं, और दिखते ही रिपोर्ट अपने आप आ जाएगी।\n\nपेमेंट नहीं किया हो तो यहाँ कीजिए।", link: `₹${GHAR_PRICE} पेमेंट करें`, url: sale.url }];
    }
  }
  // A person of the team is talking: we keep quiet until a button is pressed or the budget is asked for.
  if (!id && s.human && now < s.human) { if (!START_WORDS.test(text)) return []; s.human = undefined; }
  if (id) s.human = undefined;

  // The three answers to "how is the work being done?", tapped or typed. What is not clear goes to a person.
  if (k === "work" || (s.q === "work" && !id)) {
    const w = k === "work" ? WORKS.find((x) => x[0] === v)?.[0] ?? null : workOf(text);
    if (w) return work(s, who, w);
    s.q = undefined;
    if (!HI.test(text) && !START_WORDS.test(text)) {
      if (!text && !i.other) return [];
      s.human = now + 48 * 3_600_000;
      await tellOwner("WhatsApp: an answer that needs you", `From: ${s.mobile ?? "number hidden"}${i.name ? ` (${i.name})` : ""}\n\nWe asked how the building work is being done. The answer:\n\n${text.slice(0, 1500) || "(a voice note or a picture, see WhatsApp)"}\n\nAnswer it in the dashboard's WhatsApp inbox within 24 hours.`);
      return [{ text: "आपकी बात मिल गई। जवाब इसी चैट में आएगा।" }];
    }
  }
  if (k === "go") return hello(s, who);
  if (k === "report" || k === "yes" || k === "name") {
    const l = s.lead && k !== "yes" ? null : await known(s);
    if (l) { s.a = l.a; s.lead = l.id; }
    return s.lead ? pay(s, who) : hello(s, who);
  }
  if (k === "papers") { // the button under a paid report. Not sent yet: wakeSales sends it now
    const own = v ? await lastSaleOf(v) : null, sale = own?.who === who ? own : await lastSale(who), o = !sale ? null : sale.sent_at ? await sendAgain(who, sale.order_id) : await restOf(sale, sale === own);
    return o ? [o] : [];
  }
  if (k === "rname") { s.q = "rname"; s.order = v; return [{ text: "रिपोर्ट पर जो नाम चाहिए, वह यहीं लिखिए।" }]; }
  if (s.q === "rname" && !id && text) {
    const name = text.replace(/[<>*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 60), order = s.order ?? "";
    if (!/\p{L}/u.test(name)) return [{ text: "नाम समझ नहीं आया। जो नाम चाहिए, वही लिखिए।" }];
    s.q = undefined; s.order = undefined;
    if (count(text) === 0) return [{ text: "ठीक है, नाम वही रहेगा।" }];
    if (!(await rename(who, order, name))) return [{ body: "यह रिपोर्ट नहीं मिली। हमारी टीम से पूछिए।", buttons: [TALK] }];
    s.renamed = order; // chat() sends the new copy after this answer
    return [{ text: `नाम बदल दिया: ${name}। नई कॉपी भेज रहे हैं।` }];
  }
  if (k === "edit") {
    const a = cleanAnswers({ ...START, ...s.a }); if (!a) return hello(s, who);
    if (v && (v === "city" || v === "plot" || v in RANGE)) { s.q = v as Key; return [question(v as Key)]; }
    s.q = undefined;
    return [{ body: 'नीचे का बटन दबाइए। आपके पहले वाले जवाब भरे मिलेंगे, जो बदलना हो बदलकर भेज दीजिए।\n\nयहीं बदलना हो तो "लिस्ट" लिखिए।', link: "जवाब बदलिए", url: await formUrl(s, who) }];
  }
  if (!id && /^(लिस्ट|list)$/i.test(text)) { const a = cleanAnswers({ ...START, ...s.a }); if (a) return [edits(a)]; }
  if (s.q === "mobile" && !id) {
    const m = normalizePhone(text); if (!m) return [{ text: "यह नंबर सही नहीं लगा। 10 अंक का मोबाइल नंबर लिखिए।" }];
    s.mobile = m; return budget(s, who);
  }

  const picked = id && (k === "city" || k === "plot" || k in RANGE) ? (k as Key) : null, q = picked ?? (s.q as Key | undefined);
  if (!q || !(ORDER.includes(q) || q in RANGE)) {
    if (START_WORDS.test(text) || !s.lead) return hello(s, who);
    return [{ body: "मैं अपने आप जवाब देने वाला सहायक हूँ। नीचे से चुनिए।", buttons: MENU }];
  }
  if (!id && q === "city" && (HI.test(text) || START_WORDS.test(text)) && !cities(text).some((h) => h.r < 1)) return hello(s, who);
  const r = i.other && !picked ? { bad: { ...question(q), body: "मैं अभी सिर्फ़ लिखा हुआ समझ पाता हूँ। " + AGAIN[q] } as Out } : take(s, q, i, picked ? v : undefined);
  if (r.bad) {
    s.q = q; s.miss = (s.miss ?? 0) + 1;
    return s.miss % 3 ? [r.bad] : [r.bad, { body: "मदद चाहिए तो हमारी टीम से पूछिए।", buttons: [TALK] }];
  }
  s.miss = 0;
  const left = ORDER.find((x) => !has(s.a, x)), note = r.note ? [{ text: r.note } as Out] : [];
  if (left) { s.q = left; return [...note, question(left, ORDER.indexOf(left) + 1)]; }
  return [...note, ...(await budget(s, who))];
}

/** Is a question of ours open in this chat? */
export async function asked(who: string) {
  try { return Boolean(JSON.parse((await one<{ state: string }>("SELECT state FROM wa_chats WHERE who = ?", [who]))?.state ?? "{}").q); } catch { return false; }
}

/** What the form page shows for this address. Null = the address is not known (any more). */
export async function formFor(id: string): Promise<{ a: Answers; mob: boolean } | null> {
  const f = await one<{ state: string }>("SELECT c.state FROM wa_forms f JOIN wa_chats c ON c.who = f.who WHERE f.id = ?", [id]);
  if (!f) return null;
  let s: State = { a: {} }; try { s = JSON.parse(f.state); } catch { /* unreadable: an empty form */ }
  return { a: { ...PAGE, ...s.a, extras: s.a.extras ?? [] } as Answers, mob: !s.mobile };
}

/** The form was sent off. The budget goes into the chat, if WhatsApp still lets us write (24 hours after their last word), and back to the page. */
export async function formDone(id: string, a: Answers, typed: unknown): Promise<{ money: string; house: string; sent: boolean; chat: string } | { error: string }> {
  const f = await one<{ who: string }>("SELECT who FROM wa_forms WHERE id = ?", [id]);
  if (!f) return { error: "old" };
  return inTurn(f.who, async () => {
    const row = await one<{ state: string }>("SELECT state FROM wa_chats WHERE who = ?", [f.who]);
    if (!row) return { error: "old" };
    let s: State = { a: {} }; try { s = JSON.parse(row.state); } catch { /* unreadable: start again */ }
    if (!s.mobile) { const m = normalizePhone(String(typed ?? "")); if (!m) return { error: "mobile" }; s.mobile = m; }
    if (!quoteFor(rules(), a).ok) return { error: "fit" };
    // Pressed twice, or the page sent again: the same house is not saved and sent a second time.
    const same = s.lead && s.sum && Date.now() - (s.sentAt ?? 0) < 10 * 60_000 && JSON.stringify(cleanAnswers(s.a)) === JSON.stringify(a);
    let sent = true;
    if (!same) {
      s.a = a; s.miss = 0; s.human = undefined;
      const out = await budget(s, f.who); sent = false;
      if (Date.now() - (s.heard ?? 0) < 23 * 3_600_000) for (const o of out) { sent = (await waSend(f.who, o)).ok; if (!sent) break; }
      s.sentAt = sent ? Date.now() : undefined;
      await run("UPDATE wa_chats SET state = ? WHERE who = ?", [JSON.stringify(s), f.who]);
    }
    return { ...s.sum!, sent, chat: s.ours ?? "" };
  });
}

/** Goes with everything about the payment or the report itself: whoever is there already needs no sample. */
const BUYING = /^(report|yes|name|papers|rname)(:|$)/;
/**
 * The first time somebody answers our first message: a few pages of the report of their own house, marked as a sample, with the way to the whole one.
 * Once per person, never to a buyer. When it cannot be made they simply get the ordinary answer.
 */
async function ownPagesFor(s: State, i: In): Promise<Out | null> {
  if (s.shown || !s.mobile || BUYING.test(i.id ?? "") || PAY_WORDS.test(i.text ?? "")) return null;
  const m = await one<{ id: string; lead_id: string }>("SELECT id, lead_id FROM wa_sent WHERE mobile = ? AND step = 1 AND failed_at IS NULL AND sent_at > ? ORDER BY sent_at DESC LIMIT 1", [s.mobile, Date.now() - 30 * 24 * 3_600_000]);
  const l = m && (await one<{ answers: string }>("SELECT answers FROM house_leads WHERE id = ?", [m.lead_id]));
  if (!m || !l || (await bought(s.mobile))) return null;
  try {
    const a = JSON.parse(l.answers) as Answers, html = ownSample(a), pdf = html && (await toPdf(html)), name = "SahiKaam-sample-pages.pdf", file = pdf && (await waUpload(pdf, name));
    if (!file) return null;
    s.shown = Date.now();
    return { file, name, caption: `यह आपके ही ${homeLine(a)} घर की रिपोर्ट के सैंपल पन्ने हैं: टाइल, बाथरूम की प्लंबिंग और बिजली।\n\nपूरी रिपोर्ट ${FULL_PAGES} पन्नों की है। ₹${GHAR_PRICE} में पूरी रिपोर्ट यहाँ से लीजिए: ${payUrl(m.id)}` };
  } catch (e: any) { console.error("wa own pages", e?.message); return null; }
}

/** Loads the chat, answers, keeps it, sends. Messages of one person are handled one after the other. */
export async function chat(who: string, mobile: string | null, i: In, ours = "") {
  if (!(await hit(`wa:${who}`.slice(0, 190), 120, 3_600_000))) return;
  const row = await one<{ state: string }>("SELECT state FROM wa_chats WHERE who = ?", [who]);
  let s: State = { a: {} };
  try { if (row) s = JSON.parse(row.state); } catch { /* unreadable: start again */ }
  if (mobile) s.mobile = mobile;
  s.pname = cleanName(i.name) ?? s.pname;
  // Their first word after our question about the work is its answer.
  const asked2 = await one<{ sent_at: number }>("SELECT sent_at FROM wa_sent WHERE who = ? AND step = 2 ORDER BY sent_at DESC LIMIT 1", [who]);
  if (asked2 && !s.work && Number(asked2.sent_at) > (s.heard ?? 0) && Date.now() - Number(asked2.sent_at) < 3 * 24 * 3_600_000) { s.q = "work"; s.human = undefined; }
  s.heard = Date.now(); if (ours) s.ours = ours;
  const out = await answer(s, who, i), renamed = s.renamed; delete s.renamed;
  const pages = await ownPagesFor(s, i); if (pages) out.unshift(pages); // before the answer, so that our question or its buttons stand last
  const kept = JSON.stringify(s);
  if (row) await run("UPDATE wa_chats SET state = ?, updated_at = ? WHERE who = ?", [kept, Date.now(), who]);
  else await run("INSERT INTO wa_chats (who, state, updated_at) VALUES (?, ?, ?)", [who, kept, Date.now()]);
  for (const o of out) if (!(await waSend(who, o)).ok) break;
  if (renamed) void sendReport(who, renamed).catch(() => console.error("wa renamed report"));
  // Now that they have written, a paid report that waited for it can go into the chat.
  if ((await wakeSales(who)) || PAY_WORDS.test(i.text ?? "")) lookNow();
}
