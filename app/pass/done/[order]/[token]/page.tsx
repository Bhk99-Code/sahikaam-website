import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { getUser } from "@/lib/data";
import { one } from "@/lib/db";
import { validDownloadToken } from "@/lib/downloadToken";
import { PASS_SLUG, YEAR_SLUG } from "@/lib/pass";
import { day, EN as w } from "@/lib/passWords";
import { Bought, Waiting } from "./Client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pass", robots: { index: false }, referrer: "no-referrer" };

/** After payment. The address holds a secret for this order only; it shows the pass and leads to the books. */
export default async function PassDone({ params, searchParams }: { params: { order: string; token: string }; searchParams: { m?: string } }) {
  if (!validDownloadToken(params.order, params.token)) notFound();
  const o = await one<any>("SELECT o.id, o.user_id, o.product_slug, o.amount, o.status, o.paid_at, p.fresh, u.email, u.password_hash FROM orders o JOIN pass_orders p ON p.order_id = o.id JOIN users u ON u.id = o.user_id WHERE o.id = ?", [params.order]);
  if (!o || ![PASS_SLUG, YEAR_SLUG].includes(o.product_slug)) notFound();
  const month = o.product_slug === PASS_SLUG, plan = month ? "month" : "year";
  const Frame = ({ children }: { children: React.ReactNode }) => <div className="container-x max-w-xl py-8 md:py-14">{children}</div>;
  if (o.status !== "paid") return <Frame><Waiting id={o.id} token={params.token} plan={plan} /></Frame>;

  const sub = month ? await one<any>("SELECT state, monthly, paid_until, stop_at FROM pass_subs WHERE id = ?", [o.id]) : null;
  const year = month ? null : await one<any>("SELECT expires_at FROM purchases WHERE user_id = ? AND product_slug = ?", [o.user_id, YEAR_SLUG]);
  const until = Number((month ? sub?.paid_until : year?.expires_at) ?? 0), me = await getUser(), mine = me?.id === o.user_id;
  const canFix = mine && Number(o.fresh) === 1 && !o.password_hash && Date.now() - Number(o.paid_at) < 86_400_000;
  const said: Record<string, string> = { saved: w.mailSaved, taken: w.mailTaken, no: w.mailNo, email: w.err.email };
  if (sub?.state === "double") return <Frame><div className="card p-6 sm:p-8"><p className="text-[18px] leading-relaxed text-cream">{w.doubled}</p><Link href="/library" className="btn-primary mt-5 w-full">{w.open}</Link></div></Frame>;
  return (
    <Frame>
      <Bought id={o.id} slug={o.product_slug} amount={Number(o.amount)} at={Number(o.paid_at)} />
      <div className="card p-6 sm:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-mint text-white"><Icon name="check" size={30} strokeWidth={3} /></span>
        <h1 className="mt-4 text-[32px] font-extrabold leading-tight text-cream">{w.done}</h1>
        <p className="mt-2 text-[17px] text-cream-2">{until > 0 && w.until(day(until, "en"))}</p>
        {month && sub && !sub.stop_at && <p className="mt-1 text-[15px] text-cream-2">{w.next(Number(sub.monthly), day(until, "en"))}</p>}
        {mine
          ? <Link href="/library" className="btn-orange mt-6 !h-14 w-full text-[19px]"><Icon name="book" size={20} strokeWidth={2.2} /> {w.open}</Link>
          : <Link href="/login?next=/library" className="btn-primary mt-6 !h-14 w-full text-[18px]">{w.signIn}</Link>}
        <p className="mt-4 text-[16px] leading-relaxed text-cream-2 [overflow-wrap:anywhere]">{mine || Number(o.fresh) === 1 ? w.sent(o.email) : w.oldAcc(o.email)}</p>
      </div>
      <div id="mail" className="mt-4 scroll-mt-24">
        {searchParams.m && said[searchParams.m] && <p role="status" className={`mb-3 rounded-2xl p-4 text-[16px] font-semibold ${searchParams.m === "saved" ? "bg-mint/10 text-cream" : "bg-[#FEF3F2] text-[#912018]"}`}>{said[searchParams.m]}</p>}
        {canFix && (
          <details className="card p-5" open={searchParams.m === "email" || searchParams.m === "taken" || undefined}>
            <summary className="cursor-pointer text-[16px] font-semibold text-cream">{w.wrongMail}</summary>
            <form action="/api/pass/email" method="post" className="mt-4 space-y-3">
              <input type="hidden" name="id" value={o.id} /><input type="hidden" name="token" value={params.token} />
              <label className="block text-[16px] font-semibold text-cream" htmlFor="new-mail">{w.newMail}</label>
              <input id="new-mail" name="email" type="email" required autoComplete="email" autoCapitalize="none" className="field !text-[18px]" />
              <button className="btn-ghost w-full border border-ink/20">{w.saveMail}</button>
            </form>
          </details>
        )}
      </div>
    </Frame>
  );
}
