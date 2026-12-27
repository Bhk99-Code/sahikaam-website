import Link from "next/link";
import type { Metadata } from "next";
import { LeadCall } from "@/components/LeadCall";
import { LeadOffer } from "@/components/LeadOffer";
import { requireAdmin } from "@/lib/admin";
import { SITE_URL } from "@/lib/env";
import { inr as rupees } from "@/lib/format";
import { broadcastRows } from "@/lib/ghar/broadcast";
import { marksOf, NO_MARKS } from "@/lib/ghar/calls";
import { handStates } from "@/lib/ghar/waHand";
import { greeting } from "@/lib/ghar/waName";
import { ownOffer } from "@/lib/ghar/waWords";
import { messageCounts } from "@/lib/ghar/waStats";
import { leadCounts, listLeads, type LeadFilter } from "@/lib/ghar/leads";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · House calculator", robots: { index: false } };

const TABS: [LeadFilter, string][] = [["all", "All"], ["bought", "Bought"], ["not", "Not bought"]];
const LIMIT = 200;
const WORK: Record<string, string> = { given: "Contract already given", togive: "Contract still to be given", self: "Building it themselves" };
const MESSAGES: Record<number, [string, string]> = { 1: ["Budget", "5 minutes after the form, or by your press"], 3: ["Reminder", "5 hours after they wrote to us"], 2: ["How is the work done?", "the next day"] };
const when = (t: number) => new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const lakh = (v: number) => (v / 1e5).toFixed(1).replace(/\.0$/, "");

/** Owner only: who filled the house calculator, their estimate, and whether they bought the report. Made for a phone first. */
export default async function HouseLeadsPage({ searchParams }: { searchParams: { show?: string } }) {
  await requireAdmin();
  const show: LeadFilter = searchParams.show === "bought" || searchParams.show === "not" ? searchParams.show : "all";
  const [c, leads, sent, list] = await Promise.all([leadCounts(), listLeads(show, LIMIT), messageCounts(), broadcastRows()]);
  const marks = await marksOf(leads.map((l) => l.mobile)), hands = await handStates(leads.map((l) => l.mobile));
  const ownUrl = (l: { mobile: string; name: string | null }) => /^\+91[6-9]\d{9}$/.test(l.mobile) && !hands.get(l.mobile)?.ownShut ? `https://wa.me/${l.mobile.slice(1)}?text=${encodeURIComponent(ownOffer(greeting(l.name), `${SITE_URL}/ghar-kharch`, `${SITE_URL}/sample`))}` : null;
  const cards: [string, number, number][] = [["Today", c.filledToday, c.boughtToday], ["Last 7 days", c.filled7, c.bought7], ["All time", c.filledAll, c.boughtAll]];
  return (
    <div>
      <h1 className="font-display text-[26px] font-extrabold text-cream sm:text-[30px]">{show === "bought" ? "Reports given" : "House calculator"}</h1>
      <p className="mt-1 text-[14px] text-fog">{show === "bought" ? "Every report sold, who got it, and the PDF they got." : "People who filled the calculator and left a number, newest first."}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {cards.map(([label, filled, bought]) => (
          <div key={label} className="card p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-fog">{label}</p>
            <div className="mt-1 flex gap-8">
              <p><b className="font-display text-[28px] font-extrabold text-cream">{filled}</b> <span className="text-[14px] text-fog">filled</span></p>
              <p><b className="font-display text-[28px] font-extrabold text-cream">{bought}</b> <span className="text-[14px] text-fog">bought</span></p>
            </div>
          </div>
        ))}
      </div>

      {sent.length > 0 && (
        <section className="card mt-3 p-4">
          <h2 className="text-[16px] font-bold text-cream">WhatsApp messages</h2>
          <div className="mt-2 grid gap-4 lg:grid-cols-3">
            {[1, 3, 2].flatMap((k) => sent.filter((x) => x.step === k)).map((x) => (
              <div key={x.step}>
                <p className="text-[14px] text-fog"><b className="text-cream">{MESSAGES[x.step]?.[0]}</b> · {MESSAGES[x.step]?.[1]}</p>
                <dl className="mt-1 grid grid-cols-4 gap-x-3 gap-y-2">
                  {([["Sent", x.sent], ["Delivered", x.delivered], ["Read", x.read], ["Opened payment", x.opened], ["Bought", x.paid], ["Replied", x.talked], ["Stopped", x.stopped]] as [string, number][]).map(([k, v]) => (
                    <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-[12px] leading-tight text-fog">{k}</dt><dd className="text-[20px] font-bold text-cream">{v}</dd></div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          {sent.filter((x) => x.step === 4).map((x) => <p key={4} className="mt-3 text-[14px] text-fog"><b className="text-cream">Paid reports sent to the buyer</b> · {x.sent} sent, {x.delivered} delivered, {x.read} read</p>)}
          <p className="mt-3 text-[13px] text-fog">Bought = a report bought after this message and before the next one. Some people hide “Read” in WhatsApp, so the real number is higher.</p>
        </section>
      )}

      <nav aria-label="Show" className="mt-6 flex gap-2">
        {TABS.map(([key, label]) => (
          <Link key={key} href={key === "all" ? "/admin/house-leads" : `/admin/house-leads?show=${key}`} aria-current={show === key ? "page" : undefined}
            className={`flex h-11 items-center rounded-full px-4 text-[14px] font-semibold ${show === key ? "bg-ink text-white" : "bg-white text-cream-2"}`}>{label}</Link>
        ))}
      </nav>

      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {leads.map((l) => (
          <li key={l.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words text-[16px] font-bold text-cream">{l.name || "Name not given"}</p>
              {l.paid != null
                ? <span className="shrink-0 rounded-full bg-mint/10 px-2.5 py-1 text-[12px] font-bold text-cream">Bought {rupees(l.paid)}</span>
                : <span className="shrink-0 rounded-full bg-ink/[0.06] px-2.5 py-1 text-[12px] font-semibold text-fog">Not bought</span>}
            </div>
            <LeadCall mobile={l.mobile} name={l.name} marks={marks.get(l.mobile) ?? NO_MARKS} />
            {hands.get(l.mobile) && <LeadOffer lead={l.id} mobile={l.mobile} name={l.name} hand={hands.get(l.mobile)!} ownUrl={ownUrl(l)} english={l.english} />}
            <p className="text-[14px] text-cream-2">{[l.city, l.plot, l.floors, l.beds].filter(Boolean).join(" · ")}</p>
            {marks.get(l.mobile)?.work && <p className="mt-1 text-[14px] font-semibold text-cream">{WORK[marks.get(l.mobile)!.work!] ?? ""}</p>}
            <p className="mt-1 text-[15px] font-semibold text-cream">{l.total ? <>{l.short ? "Materials in the short report" : "Total in the report"}: {l.total}{l.area && <span className="font-normal text-fog"> · {l.area}</span>}</> : <>₹{lakh(l.low)} to {lakh(l.high)} lakh</>}</p>
            <p className="mt-1 text-[13px] text-fog">
              {when(l.created_at)}{l.extras ? ` · ${l.extras} extra${l.extras > 1 ? "s" : ""} picked` : ""}{l.books ? " · with the 7 books" : ""}{l.short ? " · short report, the full one not bought with it" : ""}{l.whatsapp ? " · from WhatsApp" : ""}
              {l.paid != null && l.order_id && <> · <Link href={`/admin/orders/${l.order_id}`} className="font-semibold text-saffron-500">Order</Link></>}
            </p>
            {l.paid != null && l.order_id && (l.kept
              ? <a href={`/api/admin/reports/${l.order_id}`} target="_blank" className="btn-primary mt-3 h-12 w-full text-[14px]">Open report PDF</a>
              : <p className="mt-2 text-[13px] text-fog">The report was not kept for this order.</p>)}
          </li>
        ))}
      </ul>
      {leads.length === 0 && <p className="mt-4 text-[14px] text-fog">Nobody here yet.</p>}
      {leads.length === LIMIT && <p className="mt-4 text-[14px] text-fog">Showing the newest {LIMIT}. The Excel file has the rest.</p>}

      {show === "bought" && leads.length > 0 && <p className="mt-4 text-[13px] text-fog">Each PDF is made from the report saved at the time of sale, the same way as the customer&apos;s own download, so its rates and totals do not change.</p>}
      <a href="/api/admin/ghar-leads" className="btn-ghost mt-6 h-12 w-full text-[15px] sm:w-auto sm:px-6">Download for Excel</a>
      <section className="card mt-4 p-4">
        <h2 className="text-[16px] font-bold text-cream">WhatsApp broadcast list</h2>
        <p className="mt-1 text-[14px] text-fog">{list.length} {list.length === 1 ? "number" : "numbers"}, one row each, with name, house and budget. Buyers and people who stopped our messages are left out. The list is made fresh at every download, and nothing is sent from here.</p>
        {list.length > 0 && <a href="/api/admin/ghar-leads?for=broadcast" className="btn-ghost mt-3 h-12 w-full text-[15px] sm:w-auto sm:px-6">Download broadcast list</a>}
        <p className="mt-2 text-[13px] text-fog">Upload the file as it is. Opening and saving it in Excel can spoil the numbers.</p>
      </section>
    </div>
  );
}
