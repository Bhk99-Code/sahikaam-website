import "server-only";
import { all, one } from "@/lib/db";
import { SHORT_SLUG } from "./server";
import { cityLabel } from "../../public/ghar/cities.js";

/** Everyone who left a number on the house calculator, for the owner's admin pages. Call only after getAdmin(). */
export type HouseLead = {
  id: string; order_id: string | null; name: string | null; mobile: string; city: string; plot: string; floors: string; beds: string;
  extras: number; total: string | null; area: string | null; kept: boolean; low: number; high: number; created_at: number; paid: number | null; books: boolean; short: boolean; whatsapp: boolean; english: boolean;
};
export type LeadFilter = "all" | "bought" | "not";

const IST = 19_800_000, DAY = 86_400_000;
/** Midnight in India at the start of today. */
const todayStart = () => Math.floor((Date.now() + IST) / DAY) * DAY - IST;

// "again" rows and rows with a parent are copies made for a second order of the same estimate: they count only once they are paid.
const OWN = "(l.source IS NULL OR l.source <> 'again') AND l.parent_id IS NULL";
const PAID = "o.status = 'paid'";
// The first estimate of someone who then paid through a copy is not shown beside the paid one as "not bought".
const NO_PAID_COPY = `NOT EXISTS (SELECT 1 FROM house_leads c JOIN orders p ON p.id = c.order_id WHERE p.status = 'paid' AND c.id <> l.id
  AND (c.parent_id = l.id OR (c.source = 'again' AND c.mobile = l.mobile AND c.answers = l.answers)))`;
const OPEN = `${OWN} AND (o.status IS NULL OR o.status <> 'paid') AND ${NO_PAID_COPY}`;

/** Filled = estimates with a number left; bought = paid reports, by the day the money came. */
export async function leadCounts() {
  const n = async (sql: string, args: unknown[] = []) => Number((await one<{ n: number }>(sql, args))?.n ?? 0);
  const filled = (from: number) => n(`SELECT COUNT(*) AS n FROM house_leads l WHERE ${OWN} AND l.created_at >= ?`, [from]);
  const bought = (from: number) => n(`SELECT COUNT(*) AS n FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE ${PAID} AND o.paid_at >= ?`, [from]);
  const today = todayStart(), week = today - 6 * DAY;
  const [filledToday, boughtToday, filled7, bought7, filledAll, boughtAll] = await Promise.all([filled(today), bought(today), filled(week), bought(week), filled(0), bought(0)]);
  return { filledToday, boughtToday, filled7, bought7, filledAll, boughtAll };
}

/** The big sum (full report: the house; short one: its materials) and the area as printed on the kept report's first page. */
function printed(html: string | null) {
  const m = html?.match(/<div class="big">([^<]+)<\/div><p>([\d,]+ sqft)/);
  return { total: m?.[1] ?? null, area: m?.[2] ?? null, kept: Boolean(html) };
}

const COLS = "l.id, l.order_id, l.name, l.mobile, l.answers, l.low, l.high, l.created_at, l.source, l.lang, o.status, o.amount, o.addon_slug, o.product_slug, CASE WHEN o.status = 'paid' THEN l.report_html END AS report_html";

function toLead(r: any): HouseLead {
  let a: any = {};
  try { a = JSON.parse(r.answers) ?? {}; } catch { /* an unreadable row still shows its number */ }
  const paid = r.status === "paid";
  return {
    id: r.id, order_id: r.order_id, name: r.name, mobile: r.mobile, city: a.city ? cityLabel(a.city, "en") : "City not known",
    plot: a.w && a.l ? `${a.w}×${a.l} ft` : "", floors: a.floors > 1 ? `G+${a.floors - 1}` : a.floors === 1 ? "G" : "Floors not chosen",
    beds: a.beds ? `${a.beds} bedroom${a.beds > 1 ? "s" : ""}` : "", extras: Array.isArray(a.extras) ? a.extras.length : 0, ...printed(r.report_html),
    low: Number(r.low), high: Number(r.high), created_at: Number(r.created_at), paid: paid ? Number(r.amount) : null, books: paid && Boolean(r.addon_slug), short: paid && r.product_slug === SHORT_SLUG, whatsapp: r.source === "whatsapp", english: r.lang === "en",
  };
}

export async function listLeads(filter: LeadFilter, limit = 200): Promise<HouseLead[]> {
  const where = filter === "bought" ? PAID : filter === "not" ? OPEN : `(${PAID} OR (${OPEN}))`;
  return (await all<any>(`SELECT ${COLS} FROM house_leads l LEFT JOIN orders o ON o.id = l.order_id WHERE ${where} ORDER BY l.created_at DESC LIMIT ?`, [limit])).map(toLead);
}

/** The estimate and report behind one order, for the admin order page. */
export async function reportOf(orderId: string): Promise<HouseLead | null> {
  const r = await one<any>(`SELECT ${COLS} FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.order_id = ?`, [orderId]);
  return r ? toLead(r) : null;
}
