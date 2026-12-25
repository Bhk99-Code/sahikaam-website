import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { inr } from "@/lib/format";
import { listPasses, YEAR_SLUG } from "@/lib/pass";
import { passSettings, yearOffer, yearPrice } from "@/lib/passSettings";
import { clockTime, day } from "@/lib/passWords";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · Passes", robots: { index: false } };

const STATE: Record<string, [string, string]> = {
  live: ["Active", "bg-mint/10 text-mint"], pending: ["Payment failed, trying again", "bg-[#FFF3D6] text-[#8A5A00]"], paused: ["Paused in UPI app", "bg-[#FFF3D6] text-[#8A5A00]"],
  stopped: ["Stopped", "bg-ink/[0.07] text-cream-2"], failed: ["Failed, ended", "bg-rosy/10 text-rosy"], done: ["Finished", "bg-ink/[0.07] text-cream-2"], double: ["Paid twice", "bg-rosy/10 text-rosy"],
};
const BY: Record<string, string> = { buyer: "by the buyer", year: "took the year pass", admin: "by you", bank: "in the UPI app or Razorpay" };
const FLAG: Record<string, string> = { double: "This person paid while a pass was already running. Refund this payment in Razorpay.", after_stop: "Money was taken after the buyer had stopped. Refund the last payment in Razorpay." };

export default async function AdminPasses({ searchParams }: { searchParams: { ok?: string; err?: string } }) {
  await requireAdmin();
  const s = passSettings(), offer = yearOffer(s), rows = await listPasses(), d = (t: number | null) => (t ? day(Number(t), "en") : "–");
  const years = await all<{ user_id: string; expires_at: number | null; created_at: number; email: string | null; name: string | null; amount: number | null }>(
    "SELECT p.user_id, p.expires_at, p.created_at, u.email, u.name, o.amount FROM purchases p JOIN users u ON u.id = p.user_id LEFT JOIN orders o ON o.id = p.order_id WHERE p.product_slug = ? ORDER BY p.created_at DESC LIMIT 300", [YEAR_SLUG]);
  const live = rows.filter((r) => ["live", "pending", "paused"].includes(r.state) && !r.stop_at), look = rows.filter((r) => r.flag);
  const num = (name: string, label: string, v: number | null) => <label className="text-[13px] font-semibold text-fog">{label}<input name={name} type="number" min="1" step="1" defaultValue={v ?? ""} required={name !== "offer"} className="field mt-1 block h-11 w-full" /></label>;
  const act = (action: string, label: string, more: React.ReactNode = null, cls = "btn-ghost") => <form action="/api/admin/passes" method="post" className="flex flex-wrap items-center gap-2"><input type="hidden" name="action" value={action} />{more}<button className={`${cls} h-10 px-4 text-[14px]`}>{label}</button></form>;
  return (
    <div>
      <h1 className="font-display text-[30px] font-extrabold text-cream">Passes</h1>
      <p className="mt-1 text-[14px] text-fog">Every ebook for a year (one payment) or by the month (autopay by Razorpay).</p>
      {searchParams.ok && <p role="status" className="mt-4 rounded-2xl bg-mint/10 p-3 text-[14px] text-cream">{searchParams.ok}</p>}
      {searchParams.err && <p role="alert" className="mt-4 rounded-2xl bg-rosy/10 p-3 text-[14px] text-rosy">{searchParams.err}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["Monthly, active", live.length], ["Monthly, ended", rows.length - live.length], ["Year passes", years.length], ["Money from monthly", inr([...new Map(rows.map((r) => [r.user_id, r.got])).values()].reduce((a, b) => a + b, 0))]] as const).map(([l, v]) => (
          <div key={l} className="card p-4"><p className="text-[12px] font-semibold text-fog">{l}</p><p className="mt-1 font-display text-[22px] font-extrabold text-cream">{v}</p></div>
        ))}
      </div>

      <section className="card mt-6 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-[16px] font-bold text-cream">{s.on ? "On sale" : "Hidden. The old All Access pass is sold as before."}</p>
          {act(s.on ? "off" : "on", s.on ? "Hide the passes" : "Put on sale", null, s.on ? "btn-ghost" : "btn-primary")}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/[0.07] pt-4">
          <p className="flex-1 text-[14px] text-cream-2">{s.month ? "Monthly pass: shown with the yearly one." : <>Monthly pass: hidden, only the yearly one is sold. {s.on && <>First <Link href="/pass/month" className="font-semibold text-cream underline">try it yourself</Link>: go as far as Razorpay&apos;s window and close it without paying.</>}</>}</p>
          {act(s.month ? "month_off" : "month_on", s.month ? "Hide the monthly pass" : "Show the monthly pass")}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/[0.07] pt-4">
          <p className="flex-1 text-[14px] text-cream-2">{offer ? `Offer: ${inr(offer.price)} until ${day(offer.until, "en")}, ${clockTime(offer.until, "en")}, then ${inr(s.year)}.` : `No offer is running. The year pass costs ${inr(yearPrice(s))}.`}</p>
          {offer ? act("offer_off", "End the offer now") : act("offer", "Start the offer", <><input name="days" type="number" min="1" max="60" defaultValue="7" aria-label="Days" className="field h-10 !w-20" /><span className="text-[14px] text-fog">days</span></>)}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink/[0.07] pt-4">
          <p className="flex-1 text-[14px] text-cream-2">{s.wa ? "The form says: details come by email and on WhatsApp." : "The form speaks of email only. Turn WhatsApp on after its message is approved."}</p>
          {act(s.wa ? "wa_off" : "wa_on", s.wa ? "Email only" : "Add WhatsApp")}
        </div>
        <form action="/api/admin/passes" method="post" className="mt-4 grid grid-cols-2 items-end gap-3 border-t border-ink/[0.07] pt-4 sm:grid-cols-5">
          <input type="hidden" name="action" value="prices" />
          {num("year", "Year ₹", s.year)}{num("offer", "Year, offer ₹", s.offer)}{num("first", "First month ₹", s.first)}{num("monthly", "Each month ₹", s.monthly)}
          <button className="btn-primary h-11">Save prices</button>
        </form>
      </section>

      {look.length > 0 && (
        <section className="mt-6 space-y-2">{look.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center gap-3 border border-rosy/40 p-4 text-[14px]"><p className="min-w-[220px] flex-1"><b>{r.name} · {r.email}</b><br />{FLAG[r.flag!]}</p>{act("flag_done", "Refund done", <input type="hidden" name="id" value={r.id} />)}</div>
        ))}</section>
      )}

      <h2 className="mt-10 font-display text-[20px] font-bold text-cream">Monthly passes ({rows.length})</h2>
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center gap-3 p-4 text-[14px]">
            <div className="min-w-[220px] flex-1">
              <p className="font-bold text-cream"><Link href={`/admin/users?q=${encodeURIComponent(r.email ?? r.mobile)}`} className="hover:underline">{r.name || r.email}</Link></p>
              <p className="text-[13px] text-fog">{r.email} · {r.mobile}</p>
              <p className="mt-1 text-[13px] text-cream-2">Since {d(r.first_paid_at)} · {r.payments} payment{r.payments === 1 ? "" : "s"}, {inr(r.got)} · {r.stop_at || ["failed", "done"].includes(r.state) ? `readable until ${d(r.paid_until)}` : `next ${inr(r.monthly)} on ${d(r.paid_until)}`}{r.stopped_by ? ` · stopped ${d(r.stop_at)} ${BY[r.stopped_by] ?? ""}` : ""}{r.stop_at && !r.cut_ok ? " · Razorpay has not confirmed the end yet" : ""}</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${(STATE[r.state] ?? STATE.done)[1]}`}>{(STATE[r.state] ?? [r.state])[0]}</span>
            {live.includes(r) && <details className="text-[13px]"><summary className="cursor-pointer font-semibold text-fog">Stop</summary><div className="mt-2">{act("stop", "Yes, stop the autopay", <input type="hidden" name="user_id" value={r.user_id} />)}</div></details>}
          </div>
        ))}
        {!rows.length && <p className="text-fog">Nobody yet.</p>}
      </div>

      <h2 className="mt-10 font-display text-[20px] font-bold text-cream">Year passes ({years.length})</h2>
      <div className="mt-3 flex flex-col gap-2">
        {years.map((y) => <div key={y.user_id} className="card flex flex-wrap gap-3 p-4 text-[14px]"><Link href={`/admin/users?q=${encodeURIComponent(y.email ?? y.name ?? "")}`} className="flex-1 font-bold text-cream hover:underline">{y.name || y.email}</Link><span className="text-fog">{y.amount != null ? inr(Number(y.amount)) : "given by hand"} · {d(y.created_at)} to {d(y.expires_at)}</span></div>)}
        {!years.length && <p className="text-fog">Nobody yet.</p>}
      </div>
    </div>
  );
}
