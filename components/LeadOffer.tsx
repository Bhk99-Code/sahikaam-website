"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Hand } from "@/lib/ghar/waHand";

const when = (t: number) => new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const chip = "inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-semibold", good = "bg-[#15803d]/10 text-[#166534]", bad = "bg-[#b91c1c]/10 text-[#991b1b]", dull = "bg-ink/[0.06] text-fog";
const big = "flex min-h-[48px] items-center justify-center rounded-2xl px-3 text-center text-[15px] font-bold";
const quiet = "min-h-[44px] text-[14px] font-semibold text-fog underline underline-offset-4";
const SENT: Record<NonNullable<Hand["sent"]>["state"], [string, string]> = { sent: ["भेजा, अभी पहुँचा नहीं", good], delivered: ["पहुँच गया", good], read: ["पढ़ लिया", good], failed: ["नहीं पहुँचा", bad], unsure: ["पक्का नहीं कि गया", dull] };

/** The offer for one lead: from SahiKaam's number after one more question, or from the owner's own WhatsApp. ownUrl = null while that is closed. */
export function LeadOffer({ lead, mobile, name, hand, ownUrl, english }: { lead: string; mobile: string; name: string | null; hand: Hand; ownUrl: string | null; english: boolean }) {
  const router = useRouter(), [ask, setAsk] = useState<"send" | "no" | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const post = async (action: string) => {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/admin/lead-offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lead, mobile, action }), keepalive: true });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error && r.status === 409 ? j.error : "नहीं हुआ। पेज दोबारा खोलकर देखिए।");
    } catch { setError(action === "send" ? "जवाब नहीं आया। दोबारा दबाने से पहले पेज खोलकर देखिए कि मैसेज गया या नहीं।" : "नेट नहीं चला। फिर कोशिश कीजिए।"); }
    setAsk(null); setBusy(false); router.refresh();
  };
  const both = hand.shut && hand.shut === hand.ownShut ? hand.shut : null;
  return (
    <div className="my-3 rounded-2xl bg-ink/[0.03] p-3">
      <p className="text-[14px] font-bold text-cream">₹199 का ऑफ़र WhatsApp पर</p>
      {(hand.sent || hand.own || hand.yes || hand.no) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {hand.sent && <span className={`${chip} ${SENT[hand.sent.state][1]}`}>SahiKaam से: {SENT[hand.sent.state][0]} · {when(hand.sent.at)}</span>}
          {hand.own && <span className={`${chip} ${dull}`}>आपके WhatsApp में खोला · {when(hand.own)}</span>}
          {hand.yes && <span className={`${chip} ${good}`}>फ़ोन पर हाँ कहा · {when(hand.yes)}</span>}
          {hand.no && <span className={`${chip} ${bad}`}>फ़ोन पर मना किया · {when(hand.no)}</span>}
        </div>
      )}
      {both ? <p className="mt-2 text-[14px] text-fog">बंद है: {both}</p> : ask === "send" ? (
        <div className="mt-2" role="group" aria-label="भेजने से पहले">
          <p className="text-[15px] font-semibold text-cream">{name || mobile} को SahiKaam के नंबर से भेज दूँ?</p>
          <p className="mt-1 text-[13px] text-fog">Meta करीब ₹1 लेगा।{english ? " ये अंग्रेज़ी पेज से आए हैं, मैसेज हिंदी में जाएगा।" : ""}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => post("send")} className={`${big} bg-[#15803d] text-white disabled:opacity-60`}>{busy ? "जा रहा है" : "हाँ, भेजिए"}</button>
            <button type="button" disabled={busy} onClick={() => setAsk(null)} className={`${big} bg-ink/[0.08] text-cream`}>रहने दीजिए</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <button type="button" disabled={Boolean(hand.shut)} onClick={() => { setError(""); setAsk("send"); }} className={`${big} w-full ${hand.shut ? "bg-ink/[0.06] text-fog" : "bg-[#15803d] text-white"}`}>SahiKaam से</button>
            {hand.shut && <p className="mt-1 text-[13px] leading-snug text-fog">{hand.shut}</p>}
          </div>
          <div>
            {ownUrl ? <a href={ownUrl} target="_blank" rel="noreferrer" onClick={() => void post("own")} className={`${big} w-full border-2 border-[#15803d] bg-white text-[#166534]`}>मेरे WhatsApp से</a>
              : <button type="button" disabled className={`${big} w-full bg-ink/[0.06] text-fog`}>मेरे WhatsApp से</button>}
            {hand.ownShut && <p className="mt-1 text-[13px] leading-snug text-fog">{hand.ownShut}</p>}
          </div>
        </div>
      )}
      {ask === "no" ? (
        <div className="mt-2" role="group" aria-label="मना किया">
          <p className="text-[15px] font-semibold text-cream">इन्हें आगे कोई मैसेज नहीं जाएगा। ठीक है?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => post("no")} className={`${big} bg-[#b91c1c] text-white disabled:opacity-60`}>हाँ, मना किया</button>
            <button type="button" disabled={busy} onClick={() => setAsk(null)} className={`${big} bg-ink/[0.08] text-cream`}>रहने दीजिए</button>
          </div>
        </div>
      ) : ask === null && (
        <div className="mt-1 flex flex-wrap gap-x-5">
          {hand.needYes && !hand.stopped && <button type="button" disabled={busy} onClick={() => post("yes")} className={quiet}>फ़ोन पर हाँ कहा</button>}
          {!hand.stopped && <button type="button" disabled={busy} onClick={() => { setError(""); setAsk("no"); }} className={quiet}>फ़ोन पर मना किया</button>}
          {(hand.yes || hand.no) && <button type="button" disabled={busy} onClick={() => post("undo")} className={quiet}>निशान हटाइए</button>}
        </div>
      )}
      {error && <p role="alert" className="mt-1 text-[14px] font-semibold text-[#b91c1c]">{error}</p>}
    </div>
  );
}
