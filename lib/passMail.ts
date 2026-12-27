import "server-only";
import { one } from "./db";
import { isEmailConfigured, isProduction, SITE_URL, SUPPORT_EMAIL } from "./env";
import { createMagicLink } from "./magicLink";
import { sendMail } from "./mail";
import { day, langOf, rs, type Lang } from "./passWords";
import type { Sub } from "./pass";

/** The mails of the passes, in the language the buyer chose on the form. Each function returns at once and never throws. */
type Mail = { subject: [string, string]; lines: [string, string][]; button?: { text: [string, string]; url: string }; after?: [string, string][] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function send(userId: string, make: (l: Lang, sign: () => Promise<string>) => Promise<Mail> | Mail) {
  const u = await one<{ email: string | null; active: number | null }>("SELECT email, active FROM users WHERE id = ?", [userId]);
  if (!u?.email || u.active === 0) return;
  const l = langOf((await one<{ lang: string }>("SELECT lang FROM pass_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [userId]))?.lang), i = l === "hi" ? 0 : 1;
  const m = await make(l, async () => `${SITE_URL}/magic/${await createMagicLink(userId)}`);
  const all = [...m.lines, ...(m.after ?? [])].map((x) => x[i]);
  const help = [`कोई दिक्कत हो तो इसी ईमेल का जवाब दीजिए या ${SUPPORT_EMAIL} पर लिखिए।`, `Any trouble? Reply to this email or write to ${SUPPORT_EMAIL}.`][i];
  const p = (t: string) => `<p style="margin:0 0 12px">${esc(t)}</p>`;
  const html = `<div style="font-family:sans-serif;font-size:16px;line-height:1.55;color:#0f0f11">${m.lines.map((x) => p(x[i])).join("")}${m.button ? `<p style="margin:20px 0"><a href="${m.button.url}" style="display:inline-block;background:#FF4F1F;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(m.button.text[i])}</a></p>` : ""}${(m.after ?? []).map((x) => p(x[i])).join("")}<p style="margin:20px 0 0;font-size:13px;color:#6b6e76">${esc(help)}</p></div>`;
  const text = [...m.lines.map((x) => x[i]), ...(m.button ? [`${m.button.text[i]}: ${m.button.url}`] : []), ...(m.after ?? []).map((x) => x[i]), help].join("\n\n");
  if (!isEmailConfigured) { if (!isProduction) console.log(`[local preview] mail to ${u.email}: ${m.subject[i]} (${all.length} lines)`); return; }
  await sendMail(u.email, m.subject[i], html, text);
}
const go = (what: string, p: Promise<unknown>) => { p.catch((e) => console.error("pass mail", what, e?.message)); };
const both = (f: (l: Lang) => string): [string, string] => [f("hi"), f("en")];
const OPEN: [string, string] = ["मेरी किताबें खोलिए", "Open my books"], ACCOUNT = `${SITE_URL}/account#pass`;
const LINK_NOTE: [string, string] = ["ये लिंक 7 दिन चलेगा और आपको सीधे साइन इन कर देगा। अगली बार के लिए Account में पासवर्ड बना लीजिए।", "This link works for 7 days and signs you in directly. Set a password in Account for next time."];

/** `sub.paid_until` = the day of the next debit. */
export function mailWelcome(s: Sub) {
  go("welcome", send(s.user_id, async (l, sign) => ({
    subject: ["आपका SahiKaam पास खुल गया", "Your SahiKaam pass is open"],
    lines: [both((x) => (x === "hi" ? `आपका ${rs(s.first_amount)} का पेमेंट मिल गया। अब सारी किताबें खुली हैं।` : `We received your payment of ${rs(s.first_amount)}. All the books are open now.`))],
    button: { text: OPEN, url: await sign() },
    after: [LINK_NOTE, both((x) => (x === "hi" ? `अगली कटौती ${day(s.paid_until!, x)} को ${rs(s.monthly)} की होगी, फिर हर महीने। रोकना हो तो उससे पहले Account में "पास बंद करें" दबाइए: ${ACCOUNT}` : `The next charge is ${rs(s.monthly)} on ${day(s.paid_until!, x)}, then every month. To stop it, press "Stop the pass" in Account before that day: ${ACCOUNT}`))],
  })));
}
export function mailYear(userId: string, orderId: string) {
  go("year", send(userId, async (l, sign) => {
    const o = await one<{ amount: number; expires_at: number | null }>("SELECT o.amount, p.expires_at FROM orders o LEFT JOIN purchases p ON p.user_id = o.user_id AND p.product_slug = o.product_slug WHERE o.id = ?", [orderId]);
    return {
      subject: ["आपका SahiKaam का साल वाला पास खुल गया", "Your SahiKaam year pass is open"],
      lines: [both((x) => (x === "hi" ? `आपका ${rs(Number(o?.amount ?? 0))} का पेमेंट मिल गया। अब सारी किताबें खुली हैं${o?.expires_at ? `, ${day(Number(o.expires_at), x)} तक` : ""}।` : `We received your payment of ${rs(Number(o?.amount ?? 0))}. All the books are open now${o?.expires_at ? `, until ${day(Number(o.expires_at), x)}` : ""}.`))],
      button: { text: OPEN, url: await sign() }, after: [LINK_NOTE, ["आगे अपने आप कुछ नहीं कटेगा।", "Nothing is charged by itself."]],
    };
  }));
}
export function mailReminder(s: Sub) {
  go("reminder", send(s.user_id, () => ({
    subject: both((x) => (x === "hi" ? `${day(s.paid_until!, x)} को आपके पास के ${rs(s.monthly)} कटेंगे` : `${rs(s.monthly)} for your pass on ${day(s.paid_until!, x)}`)),
    lines: [both((x) => (x === "hi" ? `आपका SahiKaam पास चालू है। अगले महीने के ${rs(s.monthly)}, ${day(s.paid_until!, x)} को अपने आप कटेंगे।` : `Your SahiKaam pass is running. ${rs(s.monthly)} for the next month is charged automatically on ${day(s.paid_until!, x)}.`)),
      ["आगे पढ़ना है तो कुछ नहीं करना, बस खाते में पैसे रखिए। नहीं पढ़ना है तो नीचे से पास बंद कर दीजिए।", "To go on reading you need not do anything; just keep the money in your account. If you do not want it, stop the pass below."]],
    button: { text: ["पास देखिए या बंद कीजिए", "See or stop the pass"], url: ACCOUNT },
  })));
}
export function mailTrouble(s: Sub) {
  go("trouble", send(s.user_id, () => ({
    subject: both((x) => (x === "hi" ? `पास के ${rs(s.monthly)} नहीं कट पाए` : `The ${rs(s.monthly)} for your pass did not go through`)),
    lines: [both((x) => (x === "hi" ? `आपके SahiKaam पास के ${rs(s.monthly)} आज नहीं कट पाए। Razorpay अगले कुछ दिन फिर से कोशिश करेगा, तब तक किताबें खुली रहेंगी।` : `The ${rs(s.monthly)} for your SahiKaam pass could not be charged. Razorpay will try again over the next few days; your books stay open meanwhile.`)), ["खाते में पैसे रख लीजिए, बाकी अपने आप हो जाएगा।", "Keep the money in your account; the rest happens by itself."]],
    button: { text: ["पास देखिए", "See the pass"], url: ACCOUNT },
  })));
}
export function mailFailed(s: Sub) {
  go("failed", send(s.user_id, () => ({
    subject: ["आपका SahiKaam पास बंद हो गया", "Your SahiKaam pass has ended"],
    lines: [both((x) => (x === "hi" ? `कई कोशिशों के बाद भी ${rs(s.monthly)} नहीं कटे, इसलिए पास बंद हो गया। अब कोई पैसा नहीं कटेगा। जो किताबें अलग से खरीदी हैं, वो आपकी ही रहेंगी।` : `${rs(s.monthly)} could not be charged even after several tries, so the pass has ended. Nothing more will be charged. Books you bought on their own stay yours.`))],
    button: { text: ["फिर से शुरू कीजिए", "Start again"], url: `${SITE_URL}/pass/month` },
  })));
}
export function mailStopped(s: Sub) {
  const open = s.paid_until && s.paid_until > Date.now();
  go("stopped", send(s.user_id, () => ({
    subject: ["पास बंद हो गया, अब कुछ नहीं कटेगा", "Your pass is stopped, nothing more is charged"],
    lines: [both((x) => (x === "hi" ? `आपका महीने वाला पास बंद हो गया है${s.stopped_by === "year" ? ", क्योंकि आपने साल वाला पास ले लिया है" : ""}। अब ${rs(s.monthly)} नहीं कटेंगे।${open && s.stopped_by !== "year" ? ` ${day(s.paid_until!, x)} तक किताबें पढ़ सकते हैं।` : ""}` : `Your monthly pass is stopped${s.stopped_by === "year" ? " because you now have the year pass" : ""}. ${rs(s.monthly)} will not be charged any more.${open && s.stopped_by !== "year" ? ` You can read until ${day(s.paid_until!, x)}.` : ""}`))],
  })));
}
