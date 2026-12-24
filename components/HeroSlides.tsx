"use client";
import { Children, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

/**
 * Home page top: the house calculator first, the ebooks hero second. Moves on by itself every 8 s until the visitor touches it
 * or scrolls down. Two named buttons on top show at once that there are two slides; computers also get arrows and dots below.
 */
export function HeroSlides({ labels, children }: { labels: string[]; children: React.ReactNode }) {
  const slides = Children.toArray(children), n = slides.length;
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  const [taken, setTaken] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const go = (k: number) => { setTaken(true); setI((k + n) % n); };

  useEffect(() => {
    if (n < 2 || hover || taken || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (window.scrollY < 200) setI((k) => (k + 1) % n); }, 8000);
    return () => clearInterval(t);
  }, [n, hover, taken]);

  if (n < 2) return <>{children}</>;
  const arrow = "flex h-11 w-11 items-center justify-center rounded-full bg-night-2 text-cream shadow-card transition hover:shadow-lift";
  return (
    <div role="group" aria-roledescription="carousel" aria-label="Featured" className="relative [overflow-x:clip]"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setTaken(true)}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const a = touch.current, b = e.changedTouches[0]; touch.current = null;
        if (!a) return;
        const dx = b.clientX - a.x, dy = b.clientY - a.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(Math.min(n - 1, Math.max(0, i + (dx < 0 ? 1 : -1))));
      }}>
      <div className="container-x flex gap-2 pt-4 lg:justify-center lg:pt-6">
        {labels.slice(0, n).map((l, k) => (
          <button key={l} type="button" aria-current={k === i} onClick={() => go(k)} className={`h-11 flex-1 rounded-full text-[14px] lg:max-w-[220px] font-semibold shadow-card transition ${k === i ? "bg-saffron-500 text-white" : "bg-night-2 text-cream-2"}`}>{l}</button>
        ))}
      </div>
      <div className="flex items-start transition-transform duration-700 ease-out motion-reduce:transition-none lg:items-center" style={{ transform: `translateX(-${i * 100}%)` }}>
        {slides.map((s, k) => (
          // inert: the slide out of sight takes no focus or taps (React 18 passes the attribute through as text)
          <div key={k} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}: ${labels[k]}`} aria-hidden={k !== i} className="w-full shrink-0" {...(k === i ? {} : ({ inert: "" } as object))}>{s}</div>
        ))}
      </div>
      {/* not positioned on purpose, so the search results of the ebooks slide open over it */}
      <div className="container-x hidden items-center justify-center gap-3 pb-12 lg:flex">
        <button type="button" aria-label="Previous slide" onClick={() => go(i - 1)} className={arrow}><Icon name="back" size={18} /></button>
        {labels.slice(0, n).map((l, k) => (
          <button key={l} type="button" aria-label={`Show slide ${k + 1}: ${l}`} aria-current={k === i} onClick={() => go(k)} className="flex h-11 items-center px-1">
            <span className={`block h-2.5 rounded-full transition-all ${k === i ? "w-8 bg-[#FF4F1F]" : "w-2.5 bg-ink/25"}`} />
          </button>
        ))}
        <button type="button" aria-label="Next slide" onClick={() => go(i + 1)} className={arrow}><Icon name="chevron" size={18} /></button>
      </div>
    </div>
  );
}
