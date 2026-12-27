import Link from "next/link";
import { categoryMap } from "@/lib/categories";
import { day, langOf, W, type Lang } from "@/lib/passWords";
import type { ShelfBook, ShelfData } from "@/lib/shelf";
import type { Product } from "@/lib/types";
import { HindiFont } from "./HindiFont";
import { Icon } from "./Icon";

const readHref = (p: Product, lang: Lang) => `/read/${p.slug}?lang=${p.editions.find((e) => !e.coming_soon && e.lang === lang)?.lang ?? p.editions.find((e) => !e.coming_soon)?.lang ?? lang}`;

function Cover({ book, lang }: { book: ShelfBook; lang: Lang }) {
  const p = book.product, total = p.editions.find((e) => !e.coming_soon && !e.parts)?.pages ?? 0, pct = total && book.page > 1 ? Math.max(4, Math.min(100, Math.round((book.page / total) * 100))) : 0;
  return (
    <Link href={readHref(p, lang)} title={p.title} className="relative block transition active:scale-[0.97] sm:hover:-translate-y-1.5">
      <span className="block aspect-[3/4] overflow-hidden rounded-[3px_7px_7px_3px] shadow-[0_8px_12px_-4px_rgba(15,15,17,0.55)] ring-1 ring-ink/10">
        {p.cover_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={p.cover_url} alt={p.title} loading="lazy" className="h-full w-full object-cover" />
          : <span className="flex h-full p-2 text-[12px] font-bold leading-tight text-white" style={{ background: p.accent }}>{p.title}</span>}
      </span>
      {pct > 0 && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden rounded-b-[3px] bg-black/40"><span className="block h-full bg-[#FF4F1F]" style={{ width: `${pct}%` }} /></span>}
    </Link>
  );
}

/** Three books on a board, six on wider screens. The empty places keep the board going to the end. */
function Boards({ books, lang }: { books: ShelfBook[]; lang: Lang }) {
  const phone = (3 - (books.length % 3)) % 3, wide = (6 - (books.length % 6)) % 6;
  const place = "border-b-[10px] border-[#8A5A33] bg-gradient-to-b from-[#EFE3D3] to-[#E2D1BA] px-2.5 pt-4 shadow-[inset_0_-7px_8px_-6px_rgba(60,35,15,0.5)] sm:px-3.5";
  return (
    <ul className="grid grid-cols-3 overflow-hidden rounded-2xl sm:grid-cols-6">
      {books.map((b) => <li key={b.product.slug} className={place}><Cover book={b} lang={lang} /></li>)}
      {Array.from({ length: Math.max(phone, wide) }, (_, i) => <li key={i} aria-hidden="true" className={`${place} ${i >= phone ? "hidden sm:block" : ""} ${i >= wide ? "sm:hidden" : ""}`} />)}
    </ul>
  );
}

/** "My library" for holders of a pass: every book on a shelf, a tap opens it in the reader. */
export function Shelf({ shelf, label, lang: asked }: { shelf: ShelfData; label: string; lang?: string }) {
  const lang = langOf(asked ?? shelf.lang ?? "hi"), w = W[lang], cats = categoryMap(), groups = new Map<string, ShelfBook[]>();
  for (const b of shelf.books) groups.set(b.product.category, [...(groups.get(b.product.category) ?? []), b]);
  const bonus = (p: Product) => p.bonus.map((b, i) => (
    <a key={b.file} href={`/api/bonus/${p.slug}?i=${i}`} download className="btn-ghost h-10 border border-ink/10 px-4 text-[14px]"><Icon name="download" size={16} /> {/\.xlsx$/i.test(b.file) ? "Excel" : "PDF"}</a>
  ));
  return (
    <div lang={lang} className="hi container-x max-w-4xl py-7 md:py-12">
      <HindiFont />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[32px] font-extrabold leading-tight text-cream">{w.shelf}</h1>
          <p className="truncate text-[15px] text-fog">{label}</p>
        </div>
        <Link href={`/library?lang=${lang === "hi" ? "en" : "hi"}`} className="btn-ghost h-11 shrink-0 px-4 text-[14px]">{w.other}</Link>
        <Link href="/account" aria-label="Account" className="btn-ghost h-11 w-11 shrink-0 !px-0"><Icon name="user" size={18} /></Link>
      </div>
      {shelf.until > 0 && <p className="mt-2 text-[16px] text-cream-2">{w.openTill(day(shelf.until, lang))} {shelf.monthly && <Link href="/account#pass" className="font-semibold text-cream underline">{w.manage}</Link>}</p>}

      {shelf.fresh.length > 0 && (
        <section className="mt-6 rounded-2xl bg-[#FF4F1F] p-4 text-white">
          <h2 className="flex items-center gap-2 text-[20px] font-bold"><Icon name="sparkle" size={20} strokeWidth={2} /> {w.freshStrip}</h2>
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
            {shelf.fresh.map((b) => <div key={b.product.slug} className="w-[92px] shrink-0"><Cover book={b} lang={lang} /><p className="mt-2 line-clamp-2 text-[13px] font-semibold leading-snug">{b.product.title}</p></div>)}
          </div>
        </section>
      )}

      {shelf.reading && (
        <Link href={readHref(shelf.reading.product, lang)} className="card mt-6 flex items-center gap-4 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shelf.reading.product.cover_url && <img src={shelf.reading.product.cover_url} alt="" className="h-[84px] w-[63px] rounded-md object-cover" />}
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-[#C2380F]">{w.goOn}</span><span className="mt-0.5 block text-[17px] font-bold leading-snug text-cream">{shelf.reading.product.title}</span><span className="text-[14px] text-fog">{w.pageNo(shelf.reading.page)}</span></span>
          <Icon name="chevron" className="shrink-0 text-fog" />
        </Link>
      )}

      {[...groups].map(([key, books]) => (
        <section key={key} className="mt-8">
          <h2 className="mb-3 flex items-baseline justify-between text-[19px] font-bold text-cream">{cats[key]?.label ?? key}<span className="text-[14px] font-medium text-fog">{books.length}</span></h2>
          <Boards books={books} lang={lang} />
        </section>
      ))}

      {shelf.tools.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[22px] font-bold text-cream">{w.tools}</h2>
          <ul className="card mt-3 divide-y divide-ink/[0.07]">{shelf.tools.map((p) => <li key={p.slug} className="flex flex-wrap items-center gap-2 p-4"><span className="min-w-[180px] flex-1 text-[15px] font-semibold text-cream">{p.title}</span>{bonus(p)}</li>)}</ul>
        </section>
      )}

      {shelf.bought.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[22px] font-bold text-cream">{w.mine}</h2>
          <p className="text-[15px] text-fog">{w.mineSub}</p>
          <ul className="card mt-3 divide-y divide-ink/[0.07]">{shelf.bought.map(({ product: p }) => (
            <li key={p.slug} className="flex flex-wrap items-center gap-2 p-4"><span className="min-w-[180px] flex-1 text-[15px] font-semibold text-cream">{p.title}</span>
              {p.type === "ebook" && <Link href={readHref(p, lang)} className="btn-primary h-10 px-4 text-[14px]">{lang === "hi" ? "पढ़िए" : "Read"}</Link>}{bonus(p)}</li>
          ))}</ul>
        </section>
      )}

      <form action="/auth/signout" method="post" className="mt-10 text-center"><button className="text-[15px] font-semibold text-fog underline">{w.signOut}</button></form>
    </div>
  );
}
