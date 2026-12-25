import "server-only";
import { one } from "@/lib/db";

/** Words that make a WhatsApp profile name a shop, a greeting or nothing at all, not a person to greet. */
const NOT = /(construct|builder|develop|trad(er|ing)|\bstores?\b|\bshop|enterpris|\bpvt\b|\bltd\b|\bllp\b|compan|realt|propert|electric|hardware|suppl|service|solution|studio|digital|market|industr|agenc|furnitur|jewell|medical|computer|mobile|tours?\b|travel|hotel|restaurant|school|academy|institut|official|whatsapp|\buser\b|\badmin\b|\btest\b|\bme\b|\bmy\b|\blove|\blife\b|\bking\b|कंस्ट्रक्शन|बिल्डर|ट्रेडर|स्टोर|दुकान|शॉप|एंटरप्राइ|प्रॉपर्टी|इलेक्ट्रि|हार्डवेयर|सर्विस|होटल|^(jai|jay|shri|shree|om|radhe|har har|ram ram|जय|श्री|ॐ|ओम|राधे|हर हर|राम राम)\b|^(जय|श्री|ॐ|राधे|हर हर|राम राम) )/i;

/** A name fit to stand after "नमस्ते", or null. Emoji and signs at the ends come off; a number, a link or a sign inside means it is no name. */
export function cleanName(raw: string | null | undefined): string | null {
  let s = String(raw ?? "").normalize("NFC").replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\uFE0F\u20E3]/gu, " ").replace(/^[^\p{L}]+|[^\p{L}\p{M}.]+$/gu, "").replace(/\s+/g, " ").trim();
  s = s.replace(/^(mr|mrs|ms|shri|smt|श्री|श्रीमती)\.? /i, "").replace(/ ?(जी| ji)$/i, "").trim();
  if (!/^[\p{L}\p{M}\u200c\u200d.' -]+$/u.test(s) || NOT.test(s)) return null;
  const words = s.split(" "), letters = (s.match(/\p{L}/gu) ?? []).length;
  if (letters < 2 || words.length > 4 || [...s].length > 40 || /\.(com|in|net|org)\b/i.test(s)) return null;
  return s === s.toLowerCase() || s === s.toUpperCase() ? words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ") : s;
}

/** The first variable of our templates: "हरिओम जी", or just "जी". It is never empty and never long. */
export function greeting(name: string | null) {
  const n = cleanName(name); if (!n) return "जी";
  const short = [...n].length <= 20 ? n : n.split(" ").find((w) => (w.match(/\p{L}/gu) ?? []).length > 1) ?? "";
  return short && [...short].length <= 20 ? `${short} जी` : "जी";
}

/** What we call this number: the name typed on the site, else the profile name that came with their own WhatsApp message, else nothing. */
export async function nameOf(mobile: string): Promise<string | null> {
  const typed = (await one<{ name: string }>("SELECT name FROM house_leads WHERE mobile = ? AND name IS NOT NULL AND name <> '' ORDER BY created_at DESC LIMIT 1", [mobile]))?.name;
  if (typed) return typed;
  try { return cleanName(JSON.parse((await one<{ state: string }>("SELECT state FROM wa_chats WHERE who = ?", [mobile]))?.state ?? "{}").pname); } catch { return null; }
}
