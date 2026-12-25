import { GHAR_PRICE } from "./server";
/** Small helpers for the WhatsApp texts, no server things in here. */
const half = (v: number) => String(Math.round(v / 5e4) / 2), cr = (v: number) => String(+(v / 1e7).toFixed(2));
/** "₹34.5 से 42 लाख", the same rounding as on the page. */
export const money = (a: number, b: number) => (b >= 1e7 ? `₹${cr(a)} से ${cr(b)} करोड़` : `₹${half(a)} से ${half(b)} लाख`);

const NUM: Record<string, number> = { एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
/** Hindi digits to 0-9, small letters, single spaces. */
export const tidy = (s: string) => s.normalize("NFC").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).toLowerCase().replace(/\s+/g, " ").trim();
export function count(s: string): number | null {
  const t = tidy(s);
  if (/^(0|नहीं|नही|नहीं चाहिए|कोई नहीं|nahi|nahin|no|none|zero|शून्य)$/.test(t)) return 0;
  const d = t.match(/(?:^|[^\d.])(\d{1,2})(?![\d.])/);
  if (d) return Number(d[1]);
  for (const w of t.split(/[ ,.]+/)) if (w in NUM) return NUM[w];
  return null;
}
/** G = 1 storey, G+1 = 2. "दो मंज़िल" = 2. */
export function storeys(s: string): number | null {
  const t = tidy(s), g = t.match(/(?:g|जी|ground)\s*\+\s*(\d)/);
  if (g) return Number(g[1]) + 1;
  if (/^(g|जी|ground( floor)?( only)?|ग्राउंड( फ़्लोर| फ्लोर)?|सिर्फ़? ग्राउंड.*)$/.test(t)) return 1;
  return count(t);
}
/** "30x50", "30 by 50", "३० गुणा ५०", "30*50 ft", "30 50". A single big number is an area: {area}. */
export function plot(s: string): { w: number; l: number } | { area: number } | null {
  const t = tidy(s), n = "(\\d{1,3}(?:\\.\\d+)?)", ft = "\\s*(?:ft|feet|foot|फुट|फीट|फ़ीट|फिट|'|′)?\\s*";
  const m = t.match(new RegExp(`(?:^|[^\\d.])${n}${ft}(?:x|×|\\*|by|बाय|बाई|गुणा|गुना|इंटू|into|और|-|/|,| )${ft}${n}(?![\\d.])`));
  if (m) return { w: Math.round(+m[1] * 10) / 10, l: Math.round(+m[2] * 10) / 10 };
  const a = t.replace(/,/g, "").match(/(?:^|\D)(\d{3,6})(?!\d)/);
  return a ? { area: Number(a[1]) } : null;
}
const FL = (n: number) => (n > 1 ? `G+${n - 1}` : n === 1 ? "सिर्फ़ ग्राउंड फ़्लोर" : "मंज़िल हम तय करें");
/** "30×50 का प्लॉट, G+1, 3BHK, नागपुर": the second line of the first template. */
export const houseLine = (a: { w: number; l: number; floors: number; beds: number }, city: string) => `${a.w}×${a.l} का प्लॉट, ${FL(a.floors)}, ${a.beds}BHK, ${city}`;
export const floorName = FL;
type House = { w: number; l: number; floors: number; beds: number };
/** "30×50, G+1, 3BHK" and "30×50": the house in our own messages, before the word घर. */
export const homeLine = (a: House) => [`${a.w}×${a.l}`, a.floors > 0 && (a.floors > 1 ? `G+${a.floors - 1}` : "ग्राउंड फ़्लोर"), `${a.beds}BHK`].filter(Boolean).join(", ");
export const plotLine = (a: House) => `${a.w}×${a.l}`;

/** The offer is true only while the site charges this price. The template with the same words: sk_offer_199. */
export const OFFER_PRICE = 199, OFFER_TEMPLATE = "sk_offer_199";
/** The offer for the owner's own WhatsApp, already written. */
export const ownOffer = (hello: string, page: string, sample: string) => `नमस्ते ${hello}, SahiKaam से।\n\nआपके लिए ऑफ़र: आपके घर की पूरी डिटेल रिपोर्ट, जो ₹499 की थी, अब ₹${OFFER_PRICE} में।\n\nइसमें मिलेगा:\n• सीमेंट, सरिया, ईंट, रेत, गिट्टी: कितना और कितने का\n• बिजली, प्लंबिंग, टाइल, पेंट, दरवाज़े, खिड़की\n• मज़दूरी और सामान का अलग-अलग खर्च\n• लेबर एग्रीमेंट और चेकलिस्ट समेत 4 कागज़\n\nरिपोर्ट के 4 सैंपल पन्ने देखिए: ${sample}\n\nअपने घर की रिपोर्ट लीजिए: ${page}\n\nमैसेज नहीं चाहिए तो STOP लिख दीजिए।`;

/** How the work is done: the three buttons of the next day's question, in their order. */
export type Work = "given" | "togive" | "self";
export const WORKS: [Work, string][] = [["given", "ठेका दे दिया"], ["togive", "ठेका देना है"], ["self", "खुद करवा रहे हैं"]];
/** What each answer brings. The report leaves out a contractor's own profit; report.js says so on its first page. */
export const workSays = (w: Work, price: number) => WORK_SAYS[w].replace("₹#", `₹${price}`);
const WORK_SAYS: Record<Work, string> = {
  given: "कहीं ठेकेदार ने आपसे ज़्यादा चार्ज तो नहीं किया?\n\n₹# की रिपोर्ट में आपके घर के सामान और मज़दूरी का खर्च अलग-अलग लिखा है। उसे ठेकेदार के रेट से मिलाकर देख लीजिए। ठेकेदार का मुनाफ़ा इसमें नहीं जुड़ा है।",
  togive: "जिसे आप काम देने वाले हैं, कहीं वह आपसे ज़्यादा तो नहीं माँग रहा? रेट तय करने से पहले एक बार जाँच लीजिए।\n\n₹# छोटी रकम है, घर में फ़र्क लाखों का हो सकता है। रिपोर्ट में सामान और मज़दूरी का खर्च अलग-अलग है, ठेकेदार का मुनाफ़ा इसमें नहीं जुड़ा है।",
  self: "क्या आपने पूरा बजट बना लिया है? कहीं पैसे कम पड़ने से घर आधे में न रुक जाए, इसलिए पहले पूरा खर्च जान लीजिए।\n\n₹# की रिपोर्ट में हर सामान की गिनती और खर्च है।",
};
/** The same three answers typed. Null when it is not clear: then a person answers. */
export function workOf(s: string): Work | null {
  const t = tidy(s).replace(/[.,!?।]/g, " ").replace(/\s+/g, " ").trim(), n = t.match(/^(1|2|3)$/);
  if (n) return WORKS[Number(n[1]) - 1][0];
  const hits: Work[] = [];
  if (/(खुद|ख़ुद|khud|swayam|self|अपने आप|मजदूरी पर|मज़दूरी पर|लेबर (रेट|पर)|labou?r (rate|par|pe))/.test(t)) hits.push("self");
  if (/(नहीं|नही|nahi|nahin|not|अभी तक).*(दिया|diya|given|हुआ|hua)|(दिया|diya|given|हुआ|hua) (नहीं|नही|nahi|nahin)|(देना है|देंगे|देने वाल|देना बाकी|dena hai|denge|dene wal|dena baki|baad me|बाद में)/.test(t)) hits.push("togive");
  else if (/(दे दिया|दिया है|दे चुके|दिया हुआ|de diya|diya hai|de chuke|diya hua|given|ठेके पर (है|चल)|theke (pe|par) (hai|chal))/.test(t)) hits.push("given");
  return hits.length === 1 ? hits[0] : null;
}
