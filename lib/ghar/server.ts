import "server-only";
import fs from "fs";
import path from "path";
import { one, run } from "@/lib/db";
import { bonusDir, gharDir } from "@/lib/storage";
import { quoteFor } from "./quote.js";
import { freePages, ownPages, reportBody, shortBody } from "./report.js";
import { cityLabel } from "../../public/ghar/cities.js";

/**
 * House-cost report sold from the ad page /ghar-kharch.
 * This repository is public, so the rates are NOT in it: rulebook.json (every rate and rule), savings.json (the savings figures)
 * and, if wanted, house.jpg (cover picture) sit in the private storage folder "ghar". Without the two files the page answers 503.
 */
export const GHAR_SLUG = "ghar-kharch-report";
/** The short report: only the structure's materials (shortBody in report.js). A product of its own, so its buyer never counts as having the full one. */
export const SHORT_SLUG = "ghar-dhancha-report";
/** The prices of both reports stand here and nowhere else: pages, messages and orders all read them. */
export const GHAR_PRICE = 199;
export const SHORT_PRICE = 99;
export const isGhar = (slug: string) => slug === GHAR_SLUG || slug === SHORT_SLUG;
/** Files that go with every report; put the PDFs in <bonus folder>/ghar/. */
export const GHAR_DOCS = [
  { file: "agreement-format.pdf", title: "Labour agreement format" }, { file: "agreement-guide.pdf", title: "Agreement guide" },
  { file: "checklist.pdf", title: "House checklist" }, { file: "self-check-book.pdf", title: "House self-check book" },
];

const dir = path.join(process.cwd(), "lib", "ghar");
export const text = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");
/** The site never says "अंदाज़ा" (the owner's choice); the private files, written earlier, still do in a few notes. */
const OLD_WORDS: [RegExp, string][] = [
  [/मुफ़्त अंदाज़ा देखिए/g, "अपने घर की लागत देखिए"], [/फ़ीस, अंदाज़ा/g, "फ़ीस, करीब"], [/बाज़ार के अंदाज़े हैं/g, "बाज़ार के मोटे भाव से लिए हैं"],
  [/अंदाज़ा कितना सही है/g, "यह हिसाब कितना सही है"], [/यह बिना नक्शे का अंदाज़ा है, कोटेशन नहीं।/g, "यह हिसाब बिना नक्शे का है, असली खर्च थोड़ा कम या ज़्यादा हो सकता है। यह कोटेशन नहीं है।"], [/अंदाज़ा/g, "हिसाब"], [/अंदाज़े/g, "हिसाब"],
];
// Some keyboards write ज़ as one letter, some as two: both are met.
export const ownWords = (s: string) => OLD_WORDS.reduce((t, [r, w]) => t.replace(new RegExp(r.source.replace(/\u091c\u093c|\u095b/g, "(?:\u091c\u093c|\u095b)").replace(/\u092b\u093c|\u095e/g, "(?:\u092b\u093c|\u095e)"), "g"), w), s);
const secret = (f: string) => JSON.parse(ownWords(fs.readFileSync(path.join(gharDir(), f), "utf8")));
export const rules = () => secret("rulebook.json");
export const savings = () => secret("savings.json");
export const gharReady = () => ["rulebook.json", "savings.json"].every((f) => fs.existsSync(path.join(gharDir(), f)));

export type Answers = { city: string; w: number; l: number; floors: number; beds: number; cars: number; balconies: number; extra: number; size: number; wall: number; extras: string[] };

/** Only whole, in-range answers and a city from the list get through; anything else is null. */
export function cleanAnswers(raw: any): Answers | null {
  const n = (k: string, a: number, b: number) => { const v = Number(raw?.[k]); return Number.isInteger(v) && v >= a && v <= b ? v : NaN; };
  const m = (k: string) => { const v = Math.round(Number(raw?.[k]) * 10) / 10; return v >= 10 && v <= 200 ? v : NaN; };
  const a = { city: String(raw?.city ?? ""), w: m("w"), l: m("l"), floors: n("floors", 0, 4), beds: n("beds", 1, 5), cars: n("cars", 0, 3), balconies: n("balconies", 0, 3), extra: n("extra", 0, 3), size: n("size", 0, 3), wall: n("wall", 0, 4), extras: [] as string[] };
  const known = Object.values(rules().cities.states as Record<string, [string][]>).some((l) => l.some((c) => c[0] === a.city));
  // extra work the customer ticked: the calculator's own keys, plus the stair tower; upper kitchen cabinets only with the lower ones
  const keys = [...(rules().extras as { key: string }[]).map((e) => e.key), "tower"], pick = raw?.extras ?? [];
  if (!Array.isArray(pick) || pick.some((k) => !keys.includes(k)) || (pick.includes("modUp") && !pick.includes("modLow"))) return null;
  a.extras = keys.filter((k) => pick.includes(k));
  return known && !Object.values(a).some((v) => typeof v === "number" && Number.isNaN(v)) && a.w * a.l >= 200 ? a : null;
}

/** The worked example on the home page's second slide, from today's rates. Null (no slide) while the rate files are not on the server. */
export function houseExample(): { house: string; city: string; low: string; high: string } | null {
  if (!gharReady()) return null;
  try {
    const Q = quoteFor(rules(), { city: "Chhindwara", w: 30, l: 50, floors: 2, beds: 3, cars: 1, balconies: 1, extra: 1, size: 1, wall: 1, extras: [] });
    const lakh = (v: number) => String(Math.round(v / 5e4) / 2);
    return Q.ok ? { house: "30×50 plot · 3BHK · G+1", city: "Chhindwara", low: lakh(Q.low), high: lakh(Q.high) } : null;
  } catch (e) { console.error("house example", e); return null; }
}

/** The finished report as one self-contained page (style and logo inside it). */
/** The customer's line on the first page. Without a name the line is left out, and withName puts it in later. */
const WHO = /<p class="who">[\s\S]*?<\/p>|<!--who-->/;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** A kept report with another name on it. Nothing else in it changes, so its rates stay those of the day of sale. */
export const withName = (html: string, name: string) => html.replace(WHO, () => `<p class="who">${html.includes('<html lang="en">') ? "Customer" : "ग्राहक"}: <b>${esc(name)}</b></p>`);
/** The house on the short report's sample page. Made up, never a customer's. The second one stands in when the buyer's own house has as many bedrooms as the first. */
const EXAMPLES: Answers[] = [
  { city: "Indore", w: 30, l: 40, floors: 1, beds: 2, cars: 1, balconies: 0, extra: 1, size: 1, wall: 0, extras: [] },
  { city: "Jaipur", w: 30, l: 50, floors: 2, beds: 3, cars: 1, balconies: 1, extra: 1, size: 1, wall: 0, extras: [] },
];
function exampleFor(a: Answers, lang: "hi" | "en") {
  const x = EXAMPLES.find((e) => e.beds !== a.beds)!, Q = quoteFor(rules(), x);
  return Q.ok ? { Q, city: cityLabel(x.city, lang), plot: `${x.w}×${x.l}`, price: GHAR_PRICE } : null;
}
export function reportPage(a: Answers, name: string, lang: "hi" | "en", short = false) {
  const logo = "data:image/svg+xml;base64," + Buffer.from(fs.readFileSync(path.join(process.cwd(), "public", "ghar", "logo.svg"))).toString("base64");
  const Q = quoteFor(rules(), a), city = cityLabel(a.city, lang), EN = JSON.parse(text("report-en.json"));
  const body = (short ? shortBody(Q, name, city, EN, lang, GHAR_DOCS.filter((_, i) => docPath(i)).length, exampleFor(a, lang)) : reportBody(Q, name, city, savings(), EN, lang)).replaceAll('src="logo.svg"', `src="${logo}"`);
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>SahiKaam ghar kharch report</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mukta:wght@400;600;700;800&display=block"><style>${text("report.css")}${short ? "@media print{html{font-size:11.5pt}}" : ""}</style></head><body>${name ? body : body.replace(WHO, "<!--who-->")}</body></html>`;
}

/** The kept report as the buyer sees it: the cover picture goes in only now, so it is not stored again with every order. */
export function withPicture(html: string) {
  const f = path.join(gharDir(), "house.jpg"), en = html.includes('<html lang="en">');
  if (!fs.existsSync(f)) return html;
  const alt = en ? "Picture of a house front" : "घर के सामने का चित्र", cap = en ? "The picture is only for illustration. The front of your house will be different." : "चित्र सिर्फ़ दिखाने के लिए है। आपके घर का सामना अलग होगा।";
  return html.replace("<!--pic-->", () => `<img class="pic" src="data:image/jpeg;base64,${fs.readFileSync(f).toString("base64")}" alt="${alt}"><p class="cap s">${cap}</p>`);
}

/** The free sample: four pages of a big made-up house's report, on the landing page (slider) and at /sample. Never the visitor's own house, and never the other pages. */
const SAMPLE_HOUSE: Answers = { city: "Indore", w: 40, l: 60, floors: 2, beds: 4, cars: 2, balconies: 2, extra: 1, size: 1, wall: 1, extras: [] };
const FULL_PAGES = 13;
function samplePages(lang: "hi" | "en") {
  const en = lang === "en", Q = quoteFor(rules(), SAMPLE_HOUSE), list: string[] = freePages(Q, JSON.parse(text("report-en.json")), lang);
  const tag = en ? "This is a sample report, not the report for your house" : "यह सैंपल रिपोर्ट है, आपके घर की रिपोर्ट नहीं", word = en ? "SAMPLE" : "सैंपल";
  const house = `${SAMPLE_HOUSE.w}×${SAMPLE_HOUSE.l} · ${Math.round(Q.q.est.area).toLocaleString("en-IN")} sqft · ${SAMPLE_HOUSE.beds}BHK · G+${SAMPLE_HOUSE.floors - 1} · ${cityLabel(SAMPLE_HOUSE.city, lang)}`;
  return list.map((h, i) => `<div class="a4"><div class="tag">${tag}</div><div class="top"><img src="/ghar/logo.svg" alt=""><span>${house}</span><span>${i + 1} / ${list.length}</span></div>${h}<div class="wm" aria-hidden="true"><i>${word}</i><i>${word}</i><i>${word}</i></div></div>`);
}
/** One part has a page to itself here, so the letters can be bigger than on the short report's sample page: these are read on a phone. */
const OWN_CSS = "@media print{.smp{font-size:11pt;line-height:16pt}.smp h3,.smp .hd b{font-size:14pt;line-height:19pt}.smp .no{width:19pt;height:19pt;line-height:19pt}.smp td,.smp th{font-size:11pt;line-height:14.6pt;padding-top:2pt;padding-bottom:2pt}.smp thead th,.smp small{font-size:9.5pt;line-height:13pt}.smp .flag b{font-size:21pt;line-height:27pt}.smp .card{margin-top:9pt}.smp .hd{padding-top:6pt;padding-bottom:6pt}}";
/** A few pages of the report of the visitor's own house, marked as a sample: goes on WhatsApp to whoever answers our message (waChat.ts). HTML for toPdf. */
export function ownSample(a: Answers): string | null {
  const Q = quoteFor(rules(), a);
  if (!Q.ok) return null;
  const logo = "data:image/svg+xml;base64," + fs.readFileSync(path.join(process.cwd(), "public", "ghar", "logo.svg")).toString("base64");
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>SahiKaam sample pages</title><style>${text("report.css")}${OWN_CSS}</style></head><body>${ownPages(Q, cityLabel(a.city, "hi"), JSON.parse(text("report-en.json")), FULL_PAGES, GHAR_PRICE).replaceAll('src="logo.svg"', `src="${logo}"`)}</body></html>`;
}
export { FULL_PAGES };
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mukta:wght@400;600;700;800&display=swap">';
/** The slider's inside, shown in a frame on /ghar-kharch. */
export function sampleSlides(lang: "hi" | "en") {
  const css = text("report.css"), at = css.indexOf("@media print{") + 13;
  let end = at; for (let open = 1; open; end++) open += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
  // The report's own print rules draw the small A4 pages; without them the same page is laid out for a phone, for the large view.
  return `<!DOCTYPE html><html class="slide" lang="${lang}"><head><meta charset="utf-8"><title>SahiKaam sample report</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">${FONTS}<style>${css}</style><style id="a4">${css.slice(at, end - 1)}html{font-size:10.5pt}</style><link rel="stylesheet" href="/ghar/sample.css"></head><body><div id="strip">${samplePages(lang).join("")}</div><script src="/ghar/sample.js"></script></body></html>`;
}
/** The same four pages as an ordinary page, for the link in the owner's WhatsApp message. The og: lines give the chat its picture. */
export function samplePage(site: string) {
  const title = "सैंपल: घर खर्च की रिपोर्ट के 4 पन्ने", about = `दूसरे मकान का हिसाब। आपके घर की पूरी रिपोर्ट ${FULL_PAGES} पन्नों की होगी।`, go = `<a class="own" href="/ghar-kharch">अपने घर की लागत देखिए</a>`;
  return `<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>${title} | SahiKaam</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="description" content="${about}"><meta property="og:type" content="website"><meta property="og:site_name" content="SahiKaam"><meta property="og:title" content="${title}"><meta property="og:description" content="${about}"><meta property="og:url" content="${site}/sample"><meta property="og:image" content="${site}/ghar/sample-og.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">${FONTS}<style>${text("report.css")}</style><link rel="stylesheet" href="/ghar/sample.css"></head><body class="alone"><header><img src="/ghar/logo.svg" alt="SahiKaam"><h1>${title}</h1><p>${about}</p>${go}</header>${samplePages("hi").map((p) => p.replace('class="a4"', 'class="lg"')).join("")}<footer><p>${about}</p>${go}</footer></body></html>`;
}

/** HTML to PDF by the small service in services/report-pdf (REPORT_PDF_URL). Null when it is not set up or fails. */
export async function toPdf(html: string): Promise<ArrayBuffer | null> {
  const url = process.env.REPORT_PDF_URL;
  if (!url) return null;
  // The PDF maker sits on the server's inside network with no way out, so letters and pictures travel inside the page.
  const fonts = [400, 600, 700, 800].map((w) => `@font-face{font-family:Mukta;font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(dir, "fonts", `mukta-${w}.woff2`)).toString("base64")}) format("woff2")}`).join("");
  const logo = html.match(/src="(data:image\/svg\+xml;base64,[^"]+)"/)?.[1] ?? "", en = html.includes('<html lang="en">'), word = html.includes('<main class="w short"') ? (en ? "Structure materials report" : "ढाँचे के सामान की रिपोर्ट") : en ? "House cost report" : "घर खर्च रिपोर्ट";
  const page = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${fonts}</style>`).replace("</style></head><body>", () => `${text("report-pdf.css")}</style></head><body><div class="lead"><img src="${logo}"><span>${word}</span></div>`);
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pdf`, { method: "POST", headers: { "Content-Type": "text/html; charset=utf-8" }, body: page, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`report-pdf ${res.status}`);
    return await res.arrayBuffer();
  } catch (e) { console.error("report pdf", e); return null; }
}

export const docPath = (i: number) => { const d = GHAR_DOCS[i]; const f = d && path.join(bonusDir(), "ghar", d.file); return f && fs.existsSync(f) ? f : null; };

export const leadByOrder = (orderId: string) => one<{ report_html: string | null }>("SELECT report_html FROM house_leads WHERE order_id = ?", [orderId]);
/**
 * Which WhatsApp wording stood under the number box when the number was given: the page says so itself. Null = never message this lead.
 * "hi-2" / "en-2" = the line "giving your number means we write to you on WhatsApp". true = the tick box ("hi-1") that was up for a short
 * while on 25 Dec 2026; a page kept open from then may still send it, and a box left empty sends false, which stays null.
 */
export const waLine = (v: unknown) => (v === true ? "hi-1" : v === "hi-2" || v === "en-2" ? v : null);
export const saveLead = (id: string, mobile: string, a: Answers, low: number, high: number, lang: string, source: string, wa: string | null = null, name: string | null = null) =>
  run("INSERT INTO house_leads (id, mobile, answers, low, high, lang, source, created_at, wa_yes_at, wa_line, name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, mobile, JSON.stringify(a), Math.round(low), Math.round(high), lang, source, Date.now(), wa ? Date.now() : null, wa, name]);
