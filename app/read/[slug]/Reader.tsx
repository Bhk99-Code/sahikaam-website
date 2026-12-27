"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";

type Props = {
  slug: string; title: string; lang: string; languages: { lang: string; label: string }[];
  parts: string[]; part: number; startPage: number;
  /** Pages turn like paper, and by a swipe (holders of a pass). */
  turn?: boolean;
};

export function Reader({ slug, title, lang, languages, parts, part, startPage, turn = false }: Props) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(0), touch = useRef<{ x: number; y: number } | null>(null);
  const docRef = useRef<any>(null);
  const renderTask = useRef<any>(null);
  const [page, setPage] = useState(startPage);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [jump, setJump] = useState("");
  // page is blanked while the reader is not in focus or a screenshot shortcut is pressed
  const [shield, setShield] = useState(false);
  // "image" = secure mode (server sends one watermarked page image at a time); "pdf" = fallback if the server cannot render
  const [mode, setMode] = useState<"image" | "pdf" | null>(null);
  const [notice, setNotice] = useState("");
  const bitmaps = useRef(new Map<number, Promise<ImageBitmap>>());

  // open the book once: ask the server how (page images, or the old PDF mode if it cannot render)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const q = `lang=${lang}&part=${part}`;
        const meta = await fetch(`/api/read/${slug}/meta?${q}`, { cache: "no-store" });
        if (!meta.ok) throw new Error("no access");
        const info = await meta.json();
        if (info.mode === "image") {
          if (cancelled) return;
          setMode("image");
          setPages(info.pages);
          setPage((p) => Math.min(p, info.pages));
          setStatus("ready");
          return;
        }
        const res = await fetch(`/api/read/${slug}?${q}`, { cache: "no-store" });
        if (!res.ok) throw new Error("no access");
        const data = new Uint8Array(await res.arrayBuffer());
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled) return;
        docRef.current = doc;
        setMode("pdf");
        setPages(doc.numPages);
        setPage((p) => Math.min(p, doc.numPages));
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => { cancelled = true; };
  }, [slug, lang, part]);

  const getBitmap = useCallback((n: number) => {
    let p = bitmaps.current.get(n);
    if (!p) {
      p = fetch(`/api/read/${slug}/image?lang=${lang}&part=${part}&n=${n}`, { cache: "no-store" })
        .then(async (r) => {
          if (r.status === 429) throw new Error("slow");
          if (!r.ok) throw new Error("fail");
          return createImageBitmap(await r.blob());
        });
      p.catch(() => bitmaps.current.delete(n));
      bitmaps.current.set(n, p);
      for (const k of [...bitmaps.current.keys()]) if (Math.abs(k - n) > 2) { bitmaps.current.get(k)?.then((b) => b.close()).catch(() => {}); bitmaps.current.delete(k); }
    }
    return p;
  }, [slug, lang, part]);

  const render = useCallback(async () => {
    const doc = docRef.current;
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (mode === "image" && canvas && box) {
      try {
        const bmp = await getBitmap(page);
        const dpr = window.devicePixelRatio || 1;
        const cssW = Math.min(box.clientWidth - 24, 900) * zoom;
        const w = Math.min(bmp.width, Math.round(cssW * dpr));
        // Turning: the old page (forward) or the new one (back) lies on top as a leaf and swings around the spine.
        const leaf = leafRef.current, step = page - drawn.current;
        const swing = turn && leaf && drawn.current && Math.abs(step) === 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches ? step : 0;
        const copyTo = (from: CanvasImageSource, fw: number, fh: number) => { leaf!.width = fw; leaf!.height = fh; leaf!.getContext("2d")!.drawImage(from, 0, 0, fw, fh); };
        if (swing === 1) copyTo(canvas, canvas.width, canvas.height);
        if (swing === -1) copyTo(bmp, w, Math.round((bmp.height / bmp.width) * w));
        if (swing) {
          leaf!.style.display = "block";
          const flat = "perspective(1800px) rotateY(0deg)", open = "perspective(1800px) rotateY(-105deg)";
          const a = leaf!.animate([{ transform: swing === 1 ? flat : open, filter: "brightness(1)" }, { filter: "brightness(.8)" }, { transform: swing === 1 ? open : flat, filter: "brightness(1)" }], { duration: 380, easing: "ease-in-out", fill: "forwards" });
          const end = () => { if (leaf!.dataset.n === String(page)) { a.cancel(); leaf!.style.display = "none"; } };
          leaf!.dataset.n = String(page);
          if (swing === -1) { await a.finished.catch(() => {}); if (leaf!.dataset.n !== String(page)) return; } else void a.finished.then(end, end);
          if (swing === -1) setTimeout(end, 30);
        } else if (leaf) { leaf.dataset.n = ""; leaf.style.display = "none"; }
        drawn.current = page;
        canvas.width = w;
        canvas.height = Math.round((bmp.height / bmp.width) * w);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${(bmp.height / bmp.width) * cssW}px`;
        canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        setNotice("");
        if (page < pages) getBitmap(page + 1).catch(() => {});
      } catch (e) {
        setNotice(e instanceof Error && e.message === "slow" ? "You are turning pages very fast. Please wait a minute." : "Could not load this page. Check your connection and try again.");
      }
      return;
    }
    if (!doc || !canvas || !box) return;
    const pdfPage = await doc.getPage(page);
    const base = pdfPage.getViewport({ scale: 1 });
    const fit = Math.min(box.clientWidth - 24, 900) / base.width;
    const dpr = window.devicePixelRatio || 1;
    const viewport = pdfPage.getViewport({ scale: fit * zoom * dpr });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / dpr}px`;
    canvas.style.height = `${viewport.height / dpr}px`;
    renderTask.current?.cancel?.();
    renderTask.current = pdfPage.render({ canvasContext: canvas.getContext("2d")!, viewport });
    try { await renderTask.current.promise; } catch { /* cancelled */ }
  }, [page, zoom, mode, pages, getBitmap, turn]);

  useEffect(() => { if (status === "ready") render(); }, [status, render]);
  useEffect(() => {
    const onResize = () => render();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [render]);

  // save progress (debounced)
  useEffect(() => {
    if (status !== "ready" || parts.length) return;
    const t = setTimeout(() => {
      fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, progress: page }) });
    }, 1200);
    return () => clearTimeout(t);
  }, [page, slug, status, parts.length]);

  // arrow keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") setPage((p) => Math.min(pages || p, p + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages]);

  // screenshot / copy deterrents. A web page cannot fully stop OS screenshots or a phone camera,
  // so this hides the page whenever the reader loses focus or a capture shortcut is pressed.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hideFor = (ms: number) => {
      setShield(true);
      clearTimeout(timer);
      timer = setTimeout(() => { if (document.hasFocus() && !document.hidden) setShield(false); }, ms);
    };
    const wipeClipboard = () => { navigator.clipboard?.writeText?.("").catch(() => {}); };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (k === "printscreen") { e.preventDefault(); wipeClipboard(); hideFor(2500); return; }
      // Mac Cmd+Shift (3/4/5), Windows Win+Shift+S
      if ((e.metaKey && e.shiftKey) || (e.shiftKey && k === "s" && (e.metaKey || e.getModifierState?.("OS")))) { hideFor(3000); return; }
      if (mod && ["p", "s", "c", "a", "u"].includes(k)) { e.preventDefault(); e.stopPropagation(); }
      if (k === "f12" || (mod && e.shiftKey && ["i", "j", "c"].includes(k))) { e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "printscreen") { wipeClipboard(); hideFor(2500); } };
    const onBlur = () => { clearTimeout(timer); setShield(true); };
    const onFocus = () => hideFor(400);
    const onVisibility = () => { if (document.hidden) onBlur(); else onFocus(); };
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("copy", stop);
    document.addEventListener("cut", stop);
    document.addEventListener("dragstart", stop);
    window.addEventListener("beforeprint", onBlur);
    window.addEventListener("afterprint", onFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("copy", stop);
      document.removeEventListener("cut", stop);
      document.removeEventListener("dragstart", stop);
      window.removeEventListener("beforeprint", onBlur);
      window.removeEventListener("afterprint", onFocus);
    };
  }, []);

  // The reader is a full-screen layer: freeze the page behind it so the wheel/touch never scrolls what is underneath
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow, html.style.overscrollBehavior];
    html.style.overflow = "hidden"; body.style.overflow = "hidden"; html.style.overscrollBehavior = "none";
    return () => { html.style.overflow = prev[0]; body.style.overflow = prev[1]; html.style.overscrollBehavior = prev[2]; };
  }, []);

  const go = (n: number) => setPage(Math.min(Math.max(1, n), pages || 1));

  return (
    <div className="reader fixed inset-0 z-50 flex select-none flex-col bg-[#0E0E10] text-white" onContextMenu={(e) => e.preventDefault()}>
      <style>{`@media print { html, body { display: none !important; } }
        .reader canvas { -webkit-touch-callout: none; -webkit-user-drag: none; user-select: none; }`}</style>
      <header className="flex items-center gap-2 px-3 py-3">
        <Link href="/library" aria-label="Back to library" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Icon name="back" /></Link>
        <span className="flex-1 truncate text-[15px] font-semibold">{title}</span>
        {languages.length > 1 && (
          <div role="group" aria-label="Language" className="flex rounded-full bg-white/10 p-1 text-[13px] font-bold">
            {languages.map((l) => (
              <button key={l.lang} onClick={() => router.push(`/read/${slug}?lang=${l.lang}`)} aria-pressed={l.lang === lang}
                className={`rounded-full px-3 py-1.5 ${l.lang === lang ? "bg-white text-black" : "text-white/70"}`}>{l.label}</button>
            ))}
          </div>
        )}
        {parts.length > 0 && (
          <select aria-label="Chapter" value={part} onChange={(e) => router.push(`/read/${slug}?lang=${lang}&part=${e.target.value}`)}
            className="max-w-[45vw] rounded-lg bg-white/10 px-2 py-2 text-[14px] text-white outline-none">
            {parts.map((t, i) => <option key={i} value={i} className="text-black">{t}</option>)}
          </select>
        )}
        <button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Icon name="zoomout" /></button>
        <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(1)))} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Icon name="zoomin" /></button>
      </header>

      <div ref={boxRef} className="relative flex-1 overflow-auto overscroll-contain"
        onTouchStart={turn ? (e) => { touch.current = e.touches.length === 1 && zoom <= 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; } : undefined}
        onTouchEnd={turn ? (e) => {
          const from = touch.current; touch.current = null;
          if (!from) return;
          const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > 1.8 * Math.abs(dy)) go(page + (dx < 0 ? 1 : -1));
        } : undefined}>
        <div className="mx-auto flex min-h-full w-max min-w-full justify-center p-3">
          {status === "loading" && <p className="self-center text-white/70">Opening your book…</p>}
          {status === "error" && (
            <div className="self-center text-center">
              <p className="font-semibold">Could not open the book.</p>
              <p className="mt-1 text-[14px] text-white/60">Check your internet connection, or contact Help.</p>
            </div>
          )}
          <div className={`relative ${status === "ready" ? "" : "hidden"}`}>
            <canvas ref={canvasRef} draggable={false} onContextMenu={(e) => e.preventDefault()}
              className={`block bg-white shadow-2xl transition-[filter] duration-75 ${shield ? "blur-2xl brightness-0" : ""}`} />
            {turn && <canvas ref={leafRef} aria-hidden="true" style={{ display: "none", transformOrigin: "left center" }} className={`pointer-events-none absolute inset-0 h-full w-full bg-white ${shield ? "blur-2xl brightness-0" : ""}`} />}
            {notice && <div role="alert" className="absolute inset-x-0 top-0 z-10 bg-black/80 px-4 py-3 text-center text-[14px] text-white">{notice}</div>}
            {shield && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0E0E10] px-6 text-center text-[15px] text-white/70">
                Tap or click here to continue reading.
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="flex h-[76px] items-center justify-center gap-5">
        <button aria-label="Previous page" onClick={() => go(page - 1)} disabled={page <= 1} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"><Icon name="back" /></button>
        <form onSubmit={(e) => { e.preventDefault(); if (jump) go(parseInt(jump, 10)); setJump(""); }} className="flex items-center gap-2 text-[20px] font-semibold">
          <label htmlFor="pg" className="sr-only">Page number</label>
          <input id="pg" inputMode="numeric" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))} placeholder={String(page)}
            className="w-14 rounded-lg bg-white/10 py-1 text-center text-white placeholder:text-white outline-none focus:bg-white/20" />
          <span className="text-white/50">/ {pages || "–"}</span>
        </form>
        <button aria-label="Next page" onClick={() => go(page + 1)} disabled={page >= pages} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"><Icon name="chevron" /></button>
      </footer>
    </div>
  );
}
