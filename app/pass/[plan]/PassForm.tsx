"use client";
import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { Icon } from "@/components/Icon";
import { addPaymentInfo, initiateCheckout } from "@/lib/pixel";
import { day, EN as w, monthLine, rs } from "@/lib/passWords";
import { goodEmail, meantEmail, tenDigits } from "@/lib/passForm";

type Terms = { first: number; monthly: number; next: number; back: boolean; until: number | null };
type Props = { plan: "year" | "month"; me: { name: string; mobile: string; email: string }; terms: Terms; price: number; wa: boolean; ready: boolean; keyId: string };
/** Browsers inside Facebook, Instagram and other apps: Razorpay's window often cannot hand over to a UPI app there, its own page can. */
const INAPP = /FBAN|FBAV|FB_IAB|Instagram|; wv\)/i;
const WAIT = "sk_pass_wait";

export function PassForm({ plan, me, terms: start, price, wa, ready, keyId }: Props) {
  const [name0, setName] = useState(me.name), [mobile0, setMobile] = useState(me.mobile), [email0, setEmail] = useState(me.email);
  const [terms, setTerms] = useState(start), [year, setYear] = useState(price);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [bad, setBad] = useState(""), [signIn, setSignIn] = useState(false), [page, setPage] = useState(false), [note, setNote] = useState("");
  const lock = useRef(false), box = useRef<HTMLParagraphElement>(null);
  const amount = plan === "year" ? year : terms.first, slug = plan === "year" ? "all-access" : "monthly-pass", title = plan === "year" ? "1 year pass" : "Monthly pass";
  const done = (r: { id: string; token: string }) => `/pass/done/${r.id}/${r.token}`;

  useEffect(() => { initiateCheckout(slug, title, amount); /* once */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Paid on Razorpay's own page and came back with the Back button: go and see whether the payment is in.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const look = () => {
      clearTimeout(t);
      try {
        const r = JSON.parse(sessionStorage.getItem(WAIT) ?? "null");
        if (!r?.id || Date.now() - r.at > 3 * 3600_000) return;
        setBusy(false); lock.current = false;
        void fetch("/api/pass/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) }).then((x) => x.json()).then((x) => {
          if (x.paid) { sessionStorage.removeItem(WAIT); location.replace(done(r)); } else { setNote(w.comeBack); clearTimeout(t); t = setTimeout(() => { if (sessionStorage.getItem(WAIT) && !lock.current && !document.hidden) look(); }, 6000); }
        }).catch(() => {});
      } catch { /* private window */ }
    };
    look();
    const back = (e: PageTransitionEvent) => { if (e.persisted) look(); }, seen = () => { if (!document.hidden) look(); };
    window.addEventListener("pageshow", back); document.addEventListener("visibilitychange", seen);
    return () => { clearTimeout(t); window.removeEventListener("pageshow", back); document.removeEventListener("visibilitychange", seen); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (text: string, field = "") => { setErr(text); setBad(field); setBusy(false); lock.current = false; setTimeout(() => (field ? document.getElementById(`p-${field}`)?.focus() : box.current?.scrollIntoView({ block: "center" })), 0); };

  async function pay(own: boolean) {
    if (lock.current) return; // a second press while the first one works
    // Read from the boxes themselves: some browsers fill them in without telling the page.
    const box = (id: string, had: string) => (document.getElementById(`p-${id}`) as HTMLInputElement | null)?.value ?? had, name = box("name", name0), mobile = box("mobile", mobile0), email = box("email", email0);
    setName(name); setMobile(mobile); setEmail(email);
    lock.current = true; setErr(""); setBad(""); setSignIn(false);
    if (name.trim().length < 2) return fail(w.err.name, "name");
    if (!tenDigits(mobile)) return fail(w.err.mobile, "mobile");
    if (!goodEmail(email)) return fail(w.err.email, "email");
    setBusy(true);
    const onPage = own || INAPP.test(navigator.userAgent) || !(window as any).Razorpay;
    let r: any, status = 0;
    try {
      const res = await fetch("/api/pass/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, name, mobile: tenDigits(mobile), email: email.trim(), shown: amount, page: onPage }) });
      status = res.status; r = await res.json();
    } catch { return fail(w.err.net); }
    if (status !== 200) {
      if (r.error === "terms") {
        if (plan === "year") { setYear(r.amount); return fail(w.ended(r.amount)); }
        setTerms(r.terms); return fail(r.terms.back && r.amount !== amount ? w.wasBack(r.amount) : w.changed(r.amount));
      }
      if (r.error === "running" || r.error === "has_year") { setSignIn(!me.email); return fail(r.error === "running" ? w.isRunning : w.isYear); }
      const known = w.err as Record<string, string>;
      return fail(known[r.error] ?? w.err.pay, ["name", "mobile", "email"].includes(r.error) ? r.error : "");
    }
    addPaymentInfo(slug, title, r.amount);
    if (r.url) {
      try { sessionStorage.setItem(WAIT, JSON.stringify({ id: r.id, token: r.token, at: Date.now() })); } catch { /* private window */ }
      location.href = r.url; return;
    }
    const Razorpay = (window as any).Razorpay;
    const rzp = new Razorpay({
      key: keyId, ...(r.subscription_id ? { subscription_id: r.subscription_id } : { order_id: r.order_id, amount: r.amount * 100, currency: "INR" }),
      name: "SahiKaam", description: title, prefill: { name: name.trim(), email: email.trim(), contact: tenDigits(mobile) }, theme: { color: "#FF4F1F" },
      handler: async (p: Record<string, string>) => {
        setBusy(true);
        // Even without an answer here the next page looks at the payment again.
        await fetch("/api/pass/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, token: r.token, ...p }) }).catch(() => {});
        location.replace(done(r));
      },
      modal: { ondismiss: () => { setPage(true); fail(w.closed); } },
    });
    rzp.on("payment.failed", () => { setErr(w.err.failed); setPage(true); });
    rzp.open();
  }

  const meant = meantEmail(email0);
  const field = (id: "name" | "mobile" | "email", value: string, set: (v: string) => void, more: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="block" htmlFor={`p-${id}`}>
      <span className="text-[14px] font-semibold text-cream">{w[id]}</span>
      <input id={`p-${id}`} value={value} onChange={(e) => { set(e.target.value); if (bad === id) { setBad(""); setErr(""); } }} aria-invalid={bad === id || undefined} aria-describedby={bad === id ? "p-err" : undefined}
        className={`field mt-1 !h-12 !text-[17px] ${bad === id ? "!border-[#D92D20]" : ""}`} {...more} />
      {bad === id && <span id="p-err" role="alert" className="mt-1 block text-[14px] font-semibold text-[#B42318]">{err}</span>}
    </label>
  );
  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <form noValidate onSubmit={(e) => { e.preventDefault(); void pay(false); }} className="card mt-3 space-y-3 p-4 sm:p-6">
        {/* name + autoComplete are what a phone goes by to offer the buyer's own details */}
        {field("name", name0, setName, { name: "name", type: "text", autoComplete: "name", autoCapitalize: "words", maxLength: 80 })}
        {field("mobile", mobile0, setMobile, { name: "tel", type: "tel", inputMode: "tel", autoComplete: "tel", maxLength: 24 })}
        <div>
          {field("email", email0, setEmail, { name: "email", type: "email", inputMode: "email", autoComplete: "email", maxLength: 191, readOnly: Boolean(me.email), autoCapitalize: "none", spellCheck: false })}
          {!me.email && meant && <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] text-cream"><span className="[overflow-wrap:anywhere]">{w.meant(meant)}</span><button type="button" onClick={() => setEmail(meant)} className="rounded-full bg-night-4 px-4 py-1.5 font-semibold">{w.fixIt}</button></p>}
        </div>

        <div className="border-t border-ink/10 pt-3">
          <p className="flex items-baseline justify-between gap-3"><span className="text-[16px] text-cream-2">{plan === "year" ? w.once : w.today}</span><b className="font-display text-[26px] font-extrabold leading-none text-cream">{rs(amount)}</b></p>
          {plan === "month" && <p className="mt-1 flex items-baseline justify-between gap-3 text-[16px] text-cream-2"><span>{w.from(terms.next)}</span><span className="font-semibold text-cream">{w.perMonth(terms.monthly)}</span></p>}
          {plan === "month" && terms.until && <p className="mt-2 text-[14px] text-cream-2">{w.leftOver(day(terms.until, "en"))}</p>}
        </div>

        {err && !bad && <p ref={box} role="alert" className="rounded-2xl bg-[#FEF3F2] p-4 text-[16px] font-semibold text-[#912018]">{err}{signIn && <> <a href="/login?next=/library" className="underline">{w.signIn}</a></>}</p>}
        {note && !err && <p role="status" className="rounded-2xl bg-night-4 p-4 text-[16px] text-cream">{note}</p>}
        <button disabled={busy || !ready} className="btn-orange !h-[52px] w-full text-[18px] disabled:opacity-60"><Icon name="lock" size={18} strokeWidth={2.2} /> {busy ? w.wait : w.pay(amount)}</button>
        {page && <button type="button" onClick={() => void pay(true)} disabled={busy} className="w-full text-center text-[16px] font-semibold text-cream underline">{w.page}</button>}
        <div className="space-y-0.5 text-[13px] leading-snug text-fog">
          {plan === "month" && <p className="text-[14px] text-cream-2">{monthLine(terms)}</p>}
          <p>{w.safe} <a href="/terms" className="underline">{w.terms}</a>.</p>
          <p>{wa ? w.waLine : w.mailLine}</p>
        </div>
      </form>
    </>
  );
}
