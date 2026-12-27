import "server-only";
import fs from "fs";
import path from "path";
import { all, one, run } from "./db";
import type { Bonus, Edition, Product } from "./types";

export { getUser } from "./auth";

/**
 * Products live in content/products.json (app/admin/books writes to this file directly — see
 * PRODUCTS_FILE below). Each product's id is its slug. Read fresh on every call (cached by the
 * file's mtime, same idea as lib/pricing.ts's COUPONS_FILE) so a book added from /admin/books
 * goes live immediately, no rebuild needed — same persistent-storage pattern as BOOKS_DIR etc.
 */
import { productsReadPath } from "./storage";
import { passSettings, yearOffer, yearPrice } from "./passSettings";
const THEME_ACCENT = "#FF6A3D";

function buildProducts(raw: any[]): Product[] {
  const products: Product[] = raw.map((p) => {
    const editions: Edition[] = p.editions ?? [];
    const ready = editions.filter((e) => !e.coming_soon);
    return {
      subtitle: null, description: null, mrp: null, badge: null, cover_color: p.accent ?? "#FF6A00", cover_url: null,
      level: null, is_published: true, sort_order: 100, category: "manufacturing",
      ...p,
      // Navy + ivory + gold theme: one gold accent for every book (covers keep their own colours)
      accent: THEME_ACCENT,
      id: p.slug,
      pages: p.pages ?? (ready.length ? Math.max(...ready.map((e) => e.pages ?? 0)) || null : null),
      highlights: p.highlights ?? [],
      gallery: p.gallery ?? [],
      learn: p.learn ?? [],
      inside: p.inside ?? [],
      chapters: p.chapters ?? [],
      lessons: p.lessons ?? [],
      bundle_items: p.bundle_items ?? [],
      access_days: p.access_days ?? null,
      editions,
      bonus: p.bonus ?? [],
      past_bonus: p.past_bonus ?? [],
      past_bonus_before: p.past_bonus_before ?? null,
    };
  });
  // "Everything" bundles (the All Access pass and its plans, or any bundle with include_all): every published
  // ebook counts, so a book added later is covered automatically (syncBundles gives it to existing holders).
  const everyBook = products.filter((p) => p.type === "ebook" && !p.variant_of && p.is_published !== false).map((p) => p.slug);
  for (const p of products) {
    if (p.type !== "bundle") continue;
    p.include_all = (raw.find((r) => r.slug === p.slug)?.include_all ?? (p.slug === "all-access" || p.variant_of === "all-access")) === true;
    // keep any hand-picked list (All Access names its upcoming books too) and add every published ebook on top
    if (p.include_all) p.bundle_items = [...new Set([...p.bundle_items, ...everyBook])];
  }
  // Bundles without an explicit MRP show the total of their books as the MRP.
  for (const p of products) if (p.type === "bundle" && p.mrp == null) p.mrp = p.bundle_items.reduce((n, s) => n + (products.find((x) => x.slug === s)?.price ?? 0), 0) || null;
  const pass = products.find((p) => p.slug === "all-access");
  if (pass) pricePass(pass);
  return products;
}

/**
 * While the passes are switched on (/admin/passes) the yearly pass takes its price from there, worked out each time it is asked,
 * so the launch offer ends by itself. No coupon comes on top. Switched off: everything as in products.json.
 */
function pricePass(p: Product) {
  const { price, mrp, no_coupon } = p, on = () => passSettings().on;
  Object.defineProperties(p, {
    price: { enumerable: true, get: () => (on() ? yearPrice() : price) },
    mrp: { enumerable: true, get: () => (yearOffer() ? passSettings().year : mrp) },
    no_coupon: { enumerable: true, get: () => on() || no_coupon },
  });
}

let cache: { file: string; mtimeMs: number; products: Product[] } | null = null;

function loadProducts(): Product[] {
  try {
    const file = productsReadPath();
    const stat = fs.statSync(file);
    if (cache && cache.file === file && cache.mtimeMs === stat.mtimeMs) return cache.products;
    const catalog = JSON.parse(fs.readFileSync(file, "utf8"));
    const products = buildProducts(catalog.products ?? []);
    cache = { file, mtimeMs: stat.mtimeMs, products };
    return products;
  } catch (e) {
    console.error("loadProducts", e);
    return cache?.products ?? [];
  }
}

/** How many ebooks the All Access pass covers (used in titles and copy, so it never goes stale). */
export const ALL_ACCESS_COUNT: number = loadProducts().find((p) => p.slug === "all-access")?.bundle_items.length ?? 0;

/** The edition to open: the requested language if available, else the first available one. */
export function pickEdition(product: Product, lang?: string | null): Edition | null {
  const ready = product.editions.filter((e) => !e.coming_soon);
  return ready.find((e) => e.lang === lang) ?? ready[0] ?? null;
}

export async function getProducts(): Promise<Product[]> {
  return loadProducts().filter((p) => p.is_published && !p.variant_of && p.type !== "download").sort((a, b) => a.sort_order - b.sort_order);
}

/** Published download products (e.g. wallpapers), cheapest first — they have their own landing pages, not the book lists. */
export function getDownloads(): Product[] {
  return loadProducts().filter((p) => p.type === "download" && p.is_published).sort((a, b) => a.sort_order - b.sort_order);
}

export async function getProduct(slug: string): Promise<Product | null> {
  return loadProducts().find((p) => p.slug === slug && p.is_published) ?? null;
}

/** Any product by slug, published or not (used for items a buyer already owns). */
export function findProduct(slug: string): Product | null {
  return loadProducts().find((p) => p.slug === slug) ?? null;
}

/** All published plans of a product (the product and its variants), cheapest first. */
export function getPlans(product: Product): Product[] {
  const main = product.variant_of ?? product.slug;
  return loadProducts().filter((p) => p.is_published && (p.slug === main || p.variant_of === main)).sort((a, b) => a.price - b.price);
}

export type LibraryItem = { product: Product; progress: number; purchasedAt: number; expiresAt: number | null };

// A purchase counts while it has no expiry (lifetime) or the expiry is in the future.
const ACTIVE = "(expires_at IS NULL OR expires_at > ?)";

/**
 * An active pass covers every book now in its bundle_items, including books added after it was bought:
 * add any missing purchase rows with the pass's end date (and extend shorter ones).
 */
async function syncBundles(userId: string) {
  const bundles = loadProducts().filter((p) => p.bundle_items.length);
  if (!bundles.length) return;
  const passes = await all<{ product_slug: string; order_id: string | null; expires_at: number | null }>(
    `SELECT product_slug, order_id, expires_at FROM purchases WHERE user_id = ? AND product_slug IN (${bundles.map(() => "?").join(",")}) AND ${ACTIVE}`,
    [userId, ...bundles.map((b) => b.slug), Date.now()]);
  for (const pass of passes) {
    const end = pass.expires_at == null ? null : Number(pass.expires_at);
    for (const s of findProduct(pass.product_slug)?.bundle_items ?? []) {
      const row = await one<{ expires_at: number | null }>("SELECT expires_at FROM purchases WHERE user_id = ? AND product_slug = ?", [userId, s]);
      if (!row) {
        await run("INSERT INTO purchases (user_id, product_slug, order_id, progress, created_at, expires_at) VALUES (?, ?, ?, 0, ?, ?)",
          [userId, s, pass.order_id, Date.now(), end]).catch(() => { /* a parallel request inserted it first */ });
      } else if (row.expires_at != null && (end == null || end > Number(row.expires_at))) {
        await run("UPDATE purchases SET expires_at = ? WHERE user_id = ? AND product_slug = ?", [end, userId, s]);
      }
    }
  }
}

export async function getLibrary(userId: string): Promise<LibraryItem[]> {
  await syncBundles(userId);
  const rows = await all<{ product_slug: string; progress: number; created_at: number; expires_at: number | null }>(
    `SELECT product_slug, progress, created_at, expires_at FROM purchases WHERE user_id = ? AND ${ACTIVE} ORDER BY created_at DESC`, [userId, Date.now()]);
  return rows
    .map((r) => ({ product: findProduct(r.product_slug)!, progress: Number(r.progress), purchasedAt: Number(r.created_at), expiresAt: r.expires_at == null ? null : Number(r.expires_at) }))
    .filter((r) => r.product);
}

export async function ownsProduct(userId: string, slug: string) {
  await syncBundles(userId);
  const has = async (s: string) => Boolean(await one(`SELECT 1 AS ok FROM purchases WHERE user_id = ? AND product_slug = ? AND ${ACTIVE}`, [userId, s, Date.now()]));
  if (await has(slug)) return true;
  // A bundle also counts as owned when the buyer holds every book in it (e.g. through All Access).
  const items = findProduct(slug)?.bundle_items ?? [];
  if (findProduct(slug)?.type === "bundle" && items.length) {
    for (const s of items) if (!(await has(s))) return false;
    return true;
  }
  return false;
}

/**
 * The bonus files this owner may download. Files dropped from a product (past_bonus) stay available to anyone who
 * bought, or had started paying, before past_bonus_before, and to All Access holders, whose pass still lists them.
 * They come after the current files, so with no current bonus the old download links (?i=0, ?i=1) keep working.
 */
export async function bonusFor(userId: string, product: Product): Promise<Bonus[]> {
  if (!product.past_bonus.length) return product.bonus;
  const withPast = [...product.bonus, ...product.past_bonus];
  const cutoff = product.past_bonus_before ? Date.parse(product.past_bonus_before) : NaN;
  if (Number.isNaN(cutoff)) return withPast;
  const now = Date.now();
  const bought = await one(
    `SELECT 1 AS ok FROM purchases p LEFT JOIN orders o ON o.id = p.order_id
     WHERE p.user_id = ? AND p.product_slug = ? AND (p.expires_at IS NULL OR p.expires_at > ?) AND (p.created_at < ? OR o.created_at < ?)`,
    [userId, product.slug, now, cutoff, cutoff]);
  if (bought) return withPast;
  const passes = loadProducts().filter((p) => p.include_all).map((p) => p.slug);
  const pass = passes.length ? await one(
    `SELECT 1 AS ok FROM purchases WHERE user_id = ? AND product_slug IN (${passes.map(() => "?").join(",")}) AND ${ACTIVE}`,
    [userId, ...passes, now]) : null;
  return pass ? withPast : product.bonus;
}

export async function getProgress(userId: string, slug: string) {
  const r = await one<{ progress: number }>("SELECT progress FROM purchases WHERE user_id = ? AND product_slug = ?", [userId, slug]);
  return Number(r?.progress ?? 0);
}

/** Total price of a bundle's books if bought one by one (shown as the bundle's MRP). */
export function bundleValue(product: Product) {
  return product.bundle_items.reduce((n, s) => n + (findProduct(s)?.price ?? 0), 0);
}

/** Cover images of the books inside a bundle (for the fanned-out bundle cover). */
export function bundleCovers(product: Product): string[] {
  return product.bundle_items.map((s) => findProduct(s)?.cover_url).filter((c): c is string => Boolean(c));
}
