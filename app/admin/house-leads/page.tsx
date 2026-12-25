import Link from "next/link";
import type { Metadata } from "next";
import { CallButton } from "@/components/CallButton";
import { requireAdmin } from "@/lib/admin";
import { inr as rupees } from "@/lib/format";
import { leadCounts, listLeads, type LeadFilter } from "@/lib/ghar/leads";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · House calculator", robots: { index: false } };

const TABS: [LeadFilter, string][] = [["all", "All"], ["bought", "Bought"], ["not", "Not bought"]];
const LIMIT = 200;
const when = (t: number) => new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const lakh = (v: number) => (v / 1e5).toFixed(1).replace(/\.0$/, "");

/** Owner only: who filled the house calculator, their estimate, and whether they bought the report. Made for a phone first. */
export default async function HouseLeadsPage({ searchParams }: { searchParams: { show?: string } }) {
  await requireAdmin();
  const show: LeadFilter = searchParams.show === "bought" || searchParams.show === "not" ? searchParams.show : "all";
  const [c, leads] = await Promise.all([leadCounts(), listLeads(show, LIMIT)]);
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
            <div className="my-2 flex items-center justify-between gap-3">
              <p className="min-w-0 break-words text-[17px] font-semibold text-cream">{l.mobile}</p>
              <CallButton mobile={l.mobile} name={l.name} />
            </div>
            <p className="text-[14px] text-cream-2">{[l.city, l.plot, l.floors, l.beds].filter(Boolean).join(" · ")}</p>
            <p className="mt-1 text-[15px] font-semibold text-cream">{l.total ? <>Total in the report: {l.total}{l.area && <span className="font-normal text-fog"> · {l.area}</span>}</> : <>₹{lakh(l.low)} to {lakh(l.high)} lakh</>}</p>
            <p className="mt-1 text-[13px] text-fog">
              {when(l.created_at)}{l.extras ? ` · ${l.extras} extra${l.extras > 1 ? "s" : ""} picked` : ""}{l.books ? " · with the 7 books" : ""}{l.whatsapp ? " · from WhatsApp" : ""}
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
    </div>
  );
}
