import Link from "next/link";
import { findProduct, ownsProduct } from "@/lib/data";
import type { User } from "@/lib/auth";
import type { Product } from "@/lib/types";
import { BookCover } from "./BookCover";
import { Icon } from "./Icon";
import { OfferTimer } from "./OfferTimer";
import { passBooks, passOf, termsFor, YEAR_SLUG } from "@/lib/pass";
import { monthOn, passSettings, yearOffer, yearPrice } from "@/lib/passSettings";
import { day, EN as w, monthLine, rs } from "@/lib/passWords";

const SHOWN = 9;

/** /book/all-access while the passes are on sale: two cards with a name, a price, one button and one small line, the yearly pass first. */
export async function PassPage({ user }: { user: User | null }) {
  const s = passSettings(), now = Date.now(), offer = yearOffer(s, now), price = yearPrice(s, now), both = monthOn(s);
  const books = passBooks().map((x) => findProduct(x)).filter((p): p is Product => Boolean(p)), single = books.filter((b) => b.is_published && b.price > 0).map((b) => b.price);
  const hasYear = user ? await ownsProduct(user.id, YEAR_SLUG) : false, month = user && !hasYear ? await passOf(user.id) : null, running = Boolean(month?.open && !month.stop_at);
  const asked = user && !hasYear && !running ? await termsFor(user.id, user.email ?? "", user.phone ?? "-") : null, back = Boolean(asked && !("block" in asked) && asked.back);
  const cover = (b: Product) => (b.is_published ? <Link key={b.slug} href={`/book/${b.slug}`} aria-label={b.title}><BookCover product={b} /></Link> : <BookCover key={b.slug} product={b} />);
  return (
    <div className="container-x max-w-xl pb-28 pt-6 md:pb-14 md:pt-12">
      <h1 className="font-display text-[34px] font-extrabold leading-[1.1] tracking-tight text-cream md:text-[44px]">{w.title(books.length)}</h1>
      <p className="mt-2 text-[17px] text-cream-2">{w.sub}</p>

      {(hasYear || running) && (
        <div className="card mt-6 flex flex-wrap items-center gap-4 p-5">
          <p className="flex-1 text-[16px] font-semibold text-cream">{running ? w.running(day(month!.paid_until!, "en")) : w.hasYear}</p>
          <Link href="/library" className="btn-primary">{w.open}</Link>
        </div>
      )}

      {!hasYear && (
        <section className="card mt-4 p-5 ring-2 ring-[#FF4F1F]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[19px] font-semibold text-cream">{w.year}</h2>
            {both && <span className="rounded-full bg-[#FF4F1F] px-3 py-1 text-[13px] font-bold text-white">{w.best}</span>}
          </div>
          <p className="mt-3 flex items-baseline gap-3"><b className="font-display text-[46px] font-extrabold leading-none text-cream">{rs(price)}</b>{offer && <s className="text-[20px] text-fog">{rs(s.year)}</s>}</p>
          <p className="mt-2 text-[16px] text-cream-2">{w.once}</p>
          {offer && <div className="mt-3.5"><OfferTimer until={offer.until} now={now} words={w.left} /><p className="mt-2 text-[14px] text-cream-2">{w.offerEnds(offer.until)}</p></div>}
          <Link href="/pass/year" className="btn-orange mt-4 !h-[52px] w-full text-[17px]">{w.getYear}</Link>
        </section>
      )}

      {both && !hasYear && !running && (
        <section className="card mt-3 p-5">
          <h2 className="text-[19px] font-semibold text-cream">{w.month}</h2>
          <p className="mt-3 flex items-baseline gap-2"><b className="font-display text-[36px] font-extrabold leading-none text-cream">{rs(back ? s.monthly : s.first)}</b>{!back && <span className="text-[16px] text-cream-2">{w.firstMonth}</span>}</p>
          <Link href="/pass/month" className="btn-ghost mt-4 !h-[52px] w-full border border-ink/20 text-[17px]">{w.getMonth}</Link>
          <p className="mt-2.5 text-[14px] text-cream-2">{monthLine({ ...s, back })}</p>
        </section>
      )}

      {single.length > 0 && !hasYear && <p className="mt-5 text-center"><Link href="/books" className="text-[15px] font-semibold text-cream-2 underline underline-offset-4">{w.single(Math.min(...single))}</Link></p>}

      <section className="mt-9">
        <h2 className="font-display text-[24px] font-extrabold text-cream">{w.inside}</h2>
        <div className="mt-4 grid grid-cols-3 gap-3">{books.slice(0, SHOWN).map(cover)}</div>
        {books.length > SHOWN && (
          <details className="group mt-4">
            <summary className="btn-ghost w-full cursor-pointer list-none border border-ink/15 group-open:hidden">{w.seeAll(books.length)}</summary>
            <div className="grid grid-cols-3 gap-3">{books.slice(SHOWN).map(cover)}</div>
          </details>
        )}
      </section>

      <section className="card mt-10 divide-y divide-ink/[0.07] overflow-hidden">
        {(both ? w.faq : w.faqYear).map(([ask, a]) => (
          <details key={ask} className="group">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-5 py-3.5 text-[16px] font-semibold text-cream"><span className="flex-1">{ask}</span><Icon name="down" size={20} className="text-fog transition group-open:rotate-180" /></summary>
            <p className="px-5 pb-5 text-[15px] leading-relaxed text-cream-2">{a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
