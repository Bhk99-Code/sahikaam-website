"use client";
import { useEffect, useState } from "react";

/**
 * Counts down to ONE end moment, the same for everybody: it comes from the server and does not start again on a reload.
 * `now` is the server's clock, so a wrong clock on the phone changes nothing. At the end the page loads again with the new price.
 */
export function OfferTimer({ until, now, words, dark = false }: { until: number; now: number; words: readonly string[]; dark?: boolean }) {
  const [left, setLeft] = useState(until - now);
  useEffect(() => {
    const seen = Date.now();
    const t = setInterval(() => {
      const l = until - now - (Date.now() - seen);
      setLeft(l);
      if (l <= 0) { clearInterval(t); setTimeout(() => location.reload(), 1500); }
    }, 1000);
    return () => clearInterval(t);
  }, [until, now]);
  const s = Math.max(0, Math.floor(left / 1000)), parts = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  return (
    <div role="timer" aria-live="off" className="grid max-w-[320px] grid-cols-4 gap-2 text-center">
      {parts.map((n, i) => (
        <span key={i} className={`rounded-xl py-2 ${dark ? "bg-white/10 text-white" : "bg-night-4 text-cream"}`}>
          <b className="block text-[22px] font-extrabold leading-none tabular-nums" suppressHydrationWarning>{String(n).padStart(2, "0")}</b>
          <span className="mt-1 block text-[11px] opacity-75">{words[i]}</span>
        </span>
      ))}
    </div>
  );
}
