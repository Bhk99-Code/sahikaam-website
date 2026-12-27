import "server-only";
import { findProduct, getLibrary, type LibraryItem } from "./data";
import { one } from "./db";
import { passBooks, passOf, passPages, YEAR_SLUG } from "./pass";
import { passSettings } from "./passSettings";
import type { Product } from "./types";

export type ShelfBook = { product: Product; page: number };
export type ShelfData = { until: number; monthly: boolean; books: ShelfBook[]; fresh: ShelfBook[]; reading: ShelfBook | null; bought: LibraryItem[]; tools: Product[]; lang: string | null };

/** 00:00 on the first of this month, Indian time. */
export function monthStart(now = Date.now()) {
  const IST = 330 * 60_000, d = new Date(now + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST;
}

/** What a holder of a pass sees in the library, or null for everyone else. A year pass bought before the passes were switched on shows the shelf only while they are on. */
export async function shelfOf(userId: string, now = Date.now()): Promise<ShelfData | null> {
  const month = await passOf(userId), items = await getLibrary(userId);
  const year = passSettings().on ? items.find((i) => i.product.slug === YEAR_SLUG) : undefined;
  if (!month?.open && !year) return null;
  const pages = await passPages(userId), own = new Map(items.map((i) => [i.product.slug, i]));
  const books = passBooks().map((s) => findProduct(s)).filter((p): p is Product => Boolean(p)).map((product) => ({ product, page: own.get(product.slug)?.progress || pages.get(product.slug) || 0 }));
  const last = [...pages.keys()].find((s) => (pages.get(s) ?? 0) > 1 && !own.has(s)), started = books.filter((b) => b.page > 1);
  return {
    until: year ? year.expiresAt ?? 0 : month!.paid_until!, monthly: !year, books,
    fresh: books.filter((b) => (b.product.published_at ?? 0) >= monthStart(now) && b.product.published_at! <= now),
    reading: books.find((b) => b.product.slug === last) ?? started[0] ?? null,
    bought: items.filter((i) => i.expiresAt === null && i.product.type !== "bundle"),
    tools: year ? books.map((b) => b.product).filter((p) => p.bonus.length) : [],
    lang: (await one<{ lang: string }>("SELECT lang FROM pass_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [userId]))?.lang ?? null,
  };
}
