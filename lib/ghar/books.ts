import "server-only";
import path from "path";
import { findProduct } from "@/lib/data";
import { isEmailConfigured } from "@/lib/env";
import { gharDir } from "@/lib/storage";

/**
 * The seven-book set as an add-on to the house-cost report, bought on the long page /ghar-kharch-report in one payment.
 * One order row holds both: product_slug is the report, addon_slug the set, amount the sum. lib/grant.ts gives both.
 */
export const BOOKS_SLUG = "ghar-banao-sahi";

/** Today's price of the set, from the catalog the server uses. Null (report alone) when it is not sold, or when no mail can carry the library link. */
export function booksOffer(): { price: number; mrp: number | null } | null {
  const p = findProduct(BOOKS_SLUG);
  return p?.is_published && p.price > 0 && p.bundle_items?.length && isEmailConfigured ? { price: p.price, mrp: p.mrp ?? null } : null;
}

/** The long page's own private files: index.html and the sample report's pictures. They show rates, so they are not in this public repository. */
export const longPageDir = () => path.join(gharDir(), "full");

/** The report sold with the books must not offer the same books again. */
export const withoutBooksAd = (html: string) => html.replace(/<section class="sec keep"><h2>[^<]*<\/h2><div class="card books">[\s\S]*?<\/section>/, "");
