import Link from "next/link";
import { one } from "@/lib/db";
import { openUntil, passOf, YEAR_SLUG } from "@/lib/pass";
import { monthOn, passSettings } from "@/lib/passSettings";
import { day, langOf, W } from "@/lib/passWords";
import { HindiFont } from "./HindiFont";

/** The pass in Account, with the stop button. It stays there even when the passes are no longer on sale. */
export async function PassCard({ userId, said, lang: asked }: { userId: string; said?: string; lang?: string }) {
  const s = await passOf(userId), on = passSettings().on, now = Date.now();
  const year = on ? await one<{ expires_at: number | null }>("SELECT expires_at FROM purchases WHERE user_id = ? AND product_slug = ? AND (expires_at IS NULL OR expires_at > ?)", [userId, YEAR_SLUG, now]) : null;
  if (!s && !year) return null;
  const lang = langOf(asked ?? (await one<{ lang: string }>("SELECT lang FROM pass_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [userId]))?.lang), w = W[lang];
  const runs = s && !s.stop_at && ["live", "pending", "paused"].includes(s.state), until = s ? s.paid_until ?? 0 : 0;
  const msg = said === "stopped" ? w.stopped : said === "stopping" ? w.stopping : "";
  return (
    <section id="pass" lang={lang} className="hi card mt-8 scroll-mt-24 p-5">
      <HindiFont />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[21px] font-bold text-cream">{year ? w.yearName : w.monthName}</h2>
        <span className="flex items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-[14px] font-semibold ${year || s?.state === "live" ? "bg-mint/10 text-[#0B7A50]" : "bg-night-4 text-cream"}`}>{year ? w.st.live : w.st[s!.state] ?? s!.state}</span>
          <Link href={`/account?lang=${lang === "hi" ? "en" : "hi"}#pass`} className="text-[14px] font-semibold text-fog underline">{w.other}</Link>
        </span>
      </div>
      {msg && <p role="status" className="mt-4 rounded-2xl bg-mint/10 p-4 text-[16px] font-semibold text-cream">{msg}</p>}
      {year ? (
        <p className="mt-3 text-[16px] leading-relaxed text-cream-2">{year.expires_at ? w.openTill(day(Number(year.expires_at), lang)) : ""} {w.noCut}{lang === "hi" ? "।" : "."}</p>
      ) : (
        <>
          <p className="mt-3 text-[16px] text-cream-2">{openUntil(s!) > now ? w.openTill(day(Math.max(until, runs ? now : 0), lang)) : w.closedOn(day(until, lang))}</p>
          {s!.state === "live" && <p className="mt-1 text-[17px] font-semibold text-cream">{w.cutOn(s!.monthly, day(until, lang))}</p>}
          {s!.state === "pending" && <p className="mt-2 rounded-2xl bg-[#FEF3F2] p-4 text-[16px] text-[#912018]">{w.trouble(s!.monthly)}</p>}
          {s!.state === "paused" && <p className="mt-2 text-[16px] text-cream-2">{w.pausedText}</p>}
          {runs ? (
            <details className="mt-4">
              <summary className="btn-ghost inline-flex cursor-pointer list-none border border-ink/20">{w.stop}</summary>
              <form action="/api/pass/stop" method="post" className="mt-3 rounded-2xl bg-night-4 p-4">
                <input type="hidden" name="lang" value={lang} />
                <p className="text-[16px] leading-relaxed text-cream">{w.stopSure(s!.monthly, day(until, lang))}</p>
                <div className="mt-3 flex flex-wrap gap-2"><button className="btn-primary">{w.stopYes}</button><Link href="/library" className="btn-ghost border border-ink/20">{w.stopNo}</Link></div>
              </form>
            </details>
          ) : monthOn() && <Link href="/book/all-access" className="btn-ghost mt-4 border border-ink/20">{w.startAgain}</Link>}
        </>
      )}
    </section>
  );
}
