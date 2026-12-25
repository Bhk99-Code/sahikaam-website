"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CallButton } from "./CallButton";

type Result = "talked" | "again" | null;
type Props = { mobile: string; name: string | null; marks: { pending: boolean; result: Result; at: number | null; messages: number; chat: boolean } };
const when = (t: number) => new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const mark = "inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-semibold";
const quiet = "min-h-[44px] text-[14px] font-semibold text-fog underline underline-offset-4";

/**
 * One number in the owner's lists: Call, what is known about earlier calls and messages, and the question after a call.
 * A web page cannot see a phone call end, so it asks when the owner comes back to this page after tapping Call.
 */
export function LeadCall({ mobile, name, marks }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(marks.pending), [sheet, setSheet] = useState(false), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ result: Result; at: number | null }>({ result: marks.result, at: marks.at });
  const away = useRef(false); // Call was tapped here and the owner has not come back yet
  useEffect(() => { setAsking(marks.pending); setDone({ result: marks.result, at: marks.at }); }, [marks.pending, marks.result, marks.at]);
  useEffect(() => {
    const back = () => { if (away.current && document.visibilityState === "visible") { away.current = false; setSheet(true); } };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  const send = async (action: string) => {
    const r = await fetch("/api/admin/lead-calls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mobile, action }), keepalive: true });
    if (!r.ok) throw new Error(String(r.status));
  };
  const press = () => { away.current = true; setFailed(false); setAsking(true); send("press").catch(() => {}); }; // the call itself must never wait for us
  const answer = async (a: "talked" | "again" | "cancel") => {
    setBusy(true); setFailed(false);
    try {
      await send(a);
      if (a !== "cancel") setDone({ result: a, at: Date.now() });
      away.current = false; setAsking(false); setSheet(false); router.refresh(); // the same number can stand in the list twice
    } catch { setFailed(true); }
    setBusy(false);
  };

  const question = (
    <>
      <p className="text-[16px] font-bold text-cream">{name ? `${name} से बात हुई?` : "बात हुई?"}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => answer("talked")} className="min-h-[52px] rounded-2xl bg-[#15803d] px-2 text-[16px] font-bold text-white disabled:opacity-60">बात हो गई</button>
        <button type="button" disabled={busy} onClick={() => answer("again")} className="min-h-[52px] rounded-2xl bg-[#b45309] px-2 text-[16px] font-bold text-white disabled:opacity-60">फिर से करना है</button>
      </div>
      <button type="button" disabled={busy} onClick={() => answer("cancel")} className={`mt-1 ${quiet}`}>कॉल नहीं किया</button>
      {failed && <p role="alert" className="text-[14px] font-semibold text-rosy">सेव नहीं हुआ। फिर से दबाइए।</p>}
    </>
  );
  return (
    <div className="my-2">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 break-words text-[17px] font-semibold text-cream">{mobile}</p>
        <span onClickCapture={press} className="shrink-0"><CallButton mobile={mobile} name={name} /></span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {done.result === "talked" && <span className={`${mark} bg-[#15803d]/10 text-[#166534]`}>कॉल हुआ: बात हो गई{done.at ? ` · ${when(done.at)}` : ""}</span>}
        {done.result === "again" && <span className={`${mark} bg-[#b45309]/10 text-[#92400e]`}>कॉल हुआ: फिर से करना है{done.at ? ` · ${when(done.at)}` : ""}</span>}
        {!done.result && <span className={`${mark} bg-ink/[0.06] text-fog`}>कॉल नहीं हुआ</span>}
        <span className={`${mark} ${marks.messages || marks.chat ? "bg-[#15803d]/10 text-[#166534]" : "bg-ink/[0.06] text-fog"}`}>{marks.chat ? "WhatsApp पर बात हुई" : marks.messages ? `WhatsApp मैसेज भेजा${marks.messages > 1 ? ` (${marks.messages})` : ""}` : "मैसेज नहीं भेजा"}</span>
        {!asking && <button type="button" onClick={() => { setFailed(false); setAsking(true); }} className={quiet}>{done.result ? "बदलिए" : "कॉल का नतीजा लिखिए"}</button>}
      </div>
      {asking && !sheet && <div className="mt-2 rounded-2xl bg-ink/[0.04] p-3">{question}</div>}
      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div role="dialog" aria-modal="true" aria-label="कॉल का नतीजा" className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 sm:rounded-3xl">{question}</div>
        </div>
      )}
    </div>
  );
}
