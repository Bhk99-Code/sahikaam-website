"use client";
import { useEffect, useState } from "react";
import { purchase } from "@/lib/pixel";
import { EN as w } from "@/lib/passWords";

/** Tells the Pixel of the sale once, with the order's id: our server tells Meta the same id, and Meta counts it once. */
export function Bought({ id, slug, amount, at }: { id: string; slug: string; amount: number; at: number }) {
  useEffect(() => {
    try {
      sessionStorage.removeItem("sk_pass_wait");
      if (Date.now() - at > 2 * 3600_000 || localStorage.getItem(`sk_sold_${id}`)) return;
      localStorage.setItem(`sk_sold_${id}`, "1");
    } catch { /* private window */ }
    purchase(slug, slug === "all-access" ? "1 year pass" : "Monthly pass", amount, id);
  }, [id, slug, amount, at]);
  return null;
}

/** Not known as paid yet: asks every few seconds, then says plainly what to do. */
export function Waiting({ id, token, plan }: { id: string; token: string; plan: "year" | "month" }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    let n = 0, off = false, t: ReturnType<typeof setTimeout>;
    const look = async () => {
      const r = await fetch("/api/pass/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, token }) }).then((x) => x.json()).catch(() => ({}));
      if (off) return;
      if (r.paid) return location.reload();
      if (++n === 8) setLate(true);
      t = setTimeout(look, n < 20 ? 4000 : 20_000);
    };
    void look();
    return () => { off = true; clearTimeout(t); };
  }, [id, token]);
  return (
    <div className="card p-6 sm:p-8" role="status">
      <h1 className="text-[26px] font-extrabold leading-tight text-cream">{late ? w.notPaid : w.waiting}</h1>
      <p className="mt-2 text-[17px] leading-relaxed text-cream-2">{late ? w.notPaidSub : w.waitingSub}</p>
      {late && <a href={`/pass/${plan}`} className="btn-ghost mt-5 w-full border border-ink/20">{w.retry}</a>}
    </div>
  );
}
