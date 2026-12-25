import "server-only";
import crypto from "crypto";
import fs from "fs";
import { findOrCreatePhoneUser } from "@/lib/auth";
import { all, one, run } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { isEmailConfigured, isRazorpayConfigured, SITE_URL, SUPPORT_EMAIL } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { createPaymentLink } from "@/lib/razorpay";
import { type Out, waReady, waSend, waUpload } from "@/lib/whatsapp";
import { confirmGharOrder } from "./confirm";
import { docPath, GHAR_DOCS, GHAR_PRICE, GHAR_SLUG, leadByOrder, reportPage, toPdf, withPicture } from "./server";

/**
 * The ₹499 report sold and delivered inside a WhatsApp chat. The link dies 22 hours after the customer's last word,
 * because outside 24 hours WhatsApp lets us send only approved templates: a report paid later could not be sent there.
 * Whether it is paid is always asked from Razorpay; a notice, a returned page or a message is only a reason to ask now.
 */
const LINK_MS = 22 * 3600_000, MIN = 60_000;
type Sale = { order_id: string; who: string; url: string; expires_at: number; created_at: number; next_at: number | null; done: number; tries: number; sent_at: number | null };

export const reportLink = (orderId: string) => `${SITE_URL}/api/ghar/report/${orderId}?t=${downloadToken(orderId)}`;
const DOC_HI = ["लेबर एग्रीमेंट का फ़ॉर्मेट", "एग्रीमेंट कैसे भरें", "घर की चेकलिस्ट", "घर खुद जाँचने की किताब"];
export const papers = () => GHAR_DOCS.map((d, i) => ({ file: docPath(i), name: "SahiKaam-" + d.file, hi: DOC_HI[i] })).filter((d) => d.file);

/** A link to pay for one saved budget. "paid" when this very budget was already bought. */
export async function startSale(who: string, mobile: string, leadId: string, name: string): Promise<{ url: string } | { paid: string } | null> {
  if (!isRazorpayConfigured) return null;
  const lead = await one<{ id: string; answers: string; order_id: string | null }>("SELECT id, answers, order_id FROM house_leads WHERE id = ?", [leadId]);
  if (!lead) return null;
  // Bought already, on the page or here? Then nothing is sold a second time.
  if (lead.order_id && (await confirmGharOrder(lead.order_id))) return { paid: lead.order_id };
  const html = reportPage(JSON.parse(lead.answers), name, "hi"), now = Date.now();
  // A later link belongs to a copy of the estimate, so the newest copy is the one to look at.
  const last = await one<Sale & { lead_row: string }>("SELECT s.*, l.id AS lead_row FROM wa_sales s JOIN house_leads l ON l.order_id = s.order_id WHERE l.id = ? OR l.parent_id = ? ORDER BY s.created_at DESC LIMIT 1", [lead.id, lead.id]);
  if (last) {
    if (await confirmGharOrder(last.order_id)) return { paid: last.order_id };
    if (Number(last.expires_at) - now > 60 * MIN) {
      await run("UPDATE house_leads SET name = ?, report_html = ? WHERE id = ?", [name, html, last.lead_row]);
      return { url: last.url };
    }
  }
  const user = await findOrCreatePhoneUser(mobile, name), orderId = crypto.randomUUID(), expires = now + LINK_MS;
  const link = await createPaymentLink(GHAR_PRICE, orderId, mobile, name, expires, `${SITE_URL}/ghar-paid/${orderId}/${downloadToken(orderId)}`, "SahiKaam ghar kharch report");
  let to = lead.id;
  if (last || lead.order_id) { // an earlier order may still be paid from a page left open, so it keeps its own estimate
    to = crypto.randomUUID();
    await run("INSERT INTO house_leads (id, mobile, answers, low, high, lang, source, created_at, parent_id) SELECT ?, mobile, answers, low, high, 'hi', 'whatsapp', ?, id FROM house_leads WHERE id = ?", [to, now, lead.id]);
  }
  await run("INSERT INTO orders (id, user_id, product_slug, amount, coupon_code, razorpay_order_id, status, created_at) VALUES (?, ?, ?, ?, NULL, ?, 'created', ?)", [orderId, user.id, GHAR_SLUG, GHAR_PRICE, link.id, now]);
  await run("UPDATE house_leads SET name = ?, order_id = ?, report_html = ? WHERE id = ?", [name, orderId, html, to]);
  await run("INSERT INTO wa_sales (order_id, who, url, expires_at, created_at, next_at, done, tries) VALUES (?, ?, ?, ?, ?, ?, 0, 0)", [orderId, who, link.short_url, expires, now, now + MIN]);
  return { url: link.short_url };
}

/** Sends everything of a paid report once more. */
export async function sendAgain(who: string, orderId: string): Promise<Out | null> {
  const s = await one<Sale>("SELECT * FROM wa_sales WHERE order_id = ?", [orderId]);
  if (!s) return { body: "आपकी रिपोर्ट यहाँ है।", link: "रिपोर्ट खोलिए", url: reportLink(orderId) }; // bought on the page
  if (s.who !== who) return null;
  if (s.sent_at) await run("UPDATE wa_sales SET sent_at = NULL, done = 0, tries = 0, next_at = ? WHERE order_id = ?", [Date.now(), orderId]);
  lookNow();
  return { text: "रिपोर्ट दोबारा भेज रहे हैं।" };
}

export const lastSale = (who: string) => one<Sale>("SELECT * FROM wa_sales WHERE who = ? ORDER BY created_at DESC LIMIT 1", [who]);

/** Everything a buyer gets, one message each. Item n is made only when it is its turn. */
async function item(orderId: string, n: number): Promise<Out | null | "wait"> {
  if (n === 0) return { text: "₹499 मिल गए, धन्यवाद। आपके घर की पूरी रिपोर्ट भेज रहे हैं।" };
  if (n === 1) {
    const kept = (await leadByOrder(orderId))?.report_html;
    if (!kept) return "wait";
    const pdf = await toPdf(withPicture(kept)), id = pdf && (await waUpload(pdf, "SahiKaam-ghar-kharch-report.pdf"));
    return id ? { file: id, name: "SahiKaam-ghar-kharch-report.pdf", caption: "आपके घर की पूरी रिपोर्ट" } : { body: "आपके घर की पूरी रिपोर्ट तैयार है। यहाँ से खोलिए और सहेज लीजिए।", link: "रिपोर्ट खोलिए", url: reportLink(orderId) };
  }
  const d = papers()[n - 2];
  if (!d) return null;
  const id = await waUpload(await fs.promises.readFile(d.file!), d.name);
  return id ? { file: id, name: d.name, caption: d.hi } : "wait";
}

async function handOver(s: Sale) {
  for (let n = Number(s.done); ; n++) {
    const o = await item(s.order_id, n);
    if (o === null) break;
    if (o === "wait" || !(await waSend(s.who, o)).ok) return false;
    await run("UPDATE wa_sales SET done = ? WHERE order_id = ?", [n + 1, s.order_id]);
  }
  await run("UPDATE wa_sales SET sent_at = ?, next_at = NULL WHERE order_id = ?", [Date.now(), s.order_id]);
  return true;
}

/** Looks at one sale. The lease (next_at) lets only one of several callers work on it. */
export async function look(s: Sale): Promise<boolean> {
  const now = Date.now();
  if (s.sent_at || s.next_at == null) return Boolean(s.sent_at);
  if (!(await run("UPDATE wa_sales SET next_at = ? WHERE order_id = ? AND next_at = ? AND sent_at IS NULL", [now + 5 * MIN, s.order_id, s.next_at])).changes) return false;
  if (!(await confirmGharOrder(s.order_id))) {
    const age = now - Number(s.created_at);
    // Often in the first half hour, then every 10 minutes, and a last look after the link has died.
    const next = now > Number(s.expires_at) + 30 * MIN ? null : now + (age < 30 * MIN ? MIN : 10 * MIN);
    await run("UPDATE wa_sales SET next_at = ? WHERE order_id = ?", [next, s.order_id]);
    return false;
  }
  if (await handOver(s)) return true;
  const tries = Number(s.tries) + 1;
  await run("UPDATE wa_sales SET tries = ?, next_at = ? WHERE order_id = ?", [tries, tries < 12 ? now + Math.min(tries * 2, 20) * MIN : null, s.order_id]);
  // Paid but not delivered: the owner must hear of it early.
  if (tries === 3) await tellOwner("WhatsApp: paid report not delivered", `Order ${s.order_id} is paid, but its report could not be sent on WhatsApp. It is being tried again.\nOpen it in the admin: ${SITE_URL}/admin/orders/${s.order_id}`);
  return false;
}

export async function tellOwner(subject: string, words: string) {
  if (!isEmailConfigured) return;
  const esc = words.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  await sendMail(SUPPORT_EMAIL, subject, `<p>${esc.replace(/\n/g, "<br>")}</p>`, words).catch(() => console.error("owner mail not sent"));
}

export async function lookAtSales(everyOpenOne = false) {
  if (!waReady()) return;
  const due = await all<Sale>(`SELECT * FROM wa_sales WHERE sent_at IS NULL AND next_at IS NOT NULL ${everyOpenOne ? "" : "AND next_at <= ?"} ORDER BY created_at DESC LIMIT 30`, everyOpenOne ? [] : [Date.now()]);
  for (const s of due) await look(s).catch((e) => console.error("wa sale", e?.message));
}
/** Razorpay has just told us of a payment we do not know: look at the open links now, without holding up its notice. */
export const lookNow = () => { void lookAtSales(true).catch(() => console.error("wa sales")); };
