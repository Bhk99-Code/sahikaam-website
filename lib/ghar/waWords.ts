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
