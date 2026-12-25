import Link from "next/link";
import { findProduct, getPlans } from "@/lib/data";
import { accessLabel, rupees } from "@/lib/format";
import { featuredCoupon } from "@/lib/pricing";
import { passSettings, yearOffer } from "@/lib/passSettings";
import { day } from "@/lib/passWords";

/** Thin promo strip above the header. Shorter copy on small phones so it stays on one line. */
export function OfferBar() {
  const pass = findProduct("all-access");
  if (!pass?.is_published) return null;
  const books = pass.bundle_items.length;
  const plans = getPlans(pass);
  const period = (days: number | null) => accessLabel(days).replace(" access", "").toLowerCase();
  const offer = featuredCoupon();
  const launch = yearOffer(), on = passSettings().on;
  if (launch) return (
    <Link href="/book/all-access" className="block bg-brand-gradient px-4 py-2 text-center text-[13px] font-bold text-white">
      <span className="sm:hidden">All {books} ebooks, 1 year: {rupees(launch.price)} · till {day(launch.until, "en").replace(/ \d{4}$/, "")} →</span>
      <span className="hidden sm:inline">All {books} ebooks for 1 year: {rupees(launch.price)} instead of {rupees(passSettings().year)}, until {day(launch.until, "en")} <span aria-hidden="true">→</span></span>
    </Link>
  );
  // No coupon works on the passes: the code then leads to the single ebooks.
  if (offer && on) return (
    <Link href="/books" className="block bg-brand-gradient px-4 py-2 text-center text-[13px] font-bold text-white">
      Code {offer.code} = {offer.label} on single ebooks <span aria-hidden="true">→</span>
    </Link>
  );
  if (offer) {
    return (
      <Link href="/book/all-access" className="block bg-brand-gradient px-4 py-2 text-center text-[13px] font-bold text-white">
        <span className="sm:hidden">Code {offer.code} = {offer.label} · every ebook →</span>
        <span className="hidden sm:inline">
          Use code <span className="rounded bg-white/20 px-1.5 py-0.5 tracking-wider">{offer.code}</span> for {offer.label} on every ebook · All {books} ebooks from {rupees(plans[0].price)} <span aria-hidden="true">→</span>
        </span>
      </Link>
    );
  }
  return (
    <Link href="/book/all-access" className="block bg-brand-gradient px-4 py-2 text-center text-[13px] font-bold text-white">
      <span className="sm:hidden">All {books} ebooks · from {rupees(plans[0].price)} →</span>
      <span className="hidden sm:inline">
        All Access: all {books} ebooks in Hindi &amp; English — {plans.map((p) => `${period(p.access_days)} ${rupees(p.price)}`).join(" or ")} <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
