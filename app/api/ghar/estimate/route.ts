import crypto from "crypto";
import { NextResponse } from "next/server";
import { normalizePhone } from "@/lib/auth";
import { hit } from "@/lib/rateLimit";
import { cleanAnswers, docPath, GHAR_DOCS, gharReady, rules, saveLead, savings, waLine } from "@/lib/ghar/server";
import { rememberSource } from "@/lib/dash";
import { leadToMeta } from "@/lib/meta";
import { startChain, startClock } from "@/lib/ghar/waFollow";
import { formData, publicView, quoteFor } from "@/lib/ghar/quote.js";

export const dynamic = "force-dynamic";
const notReady = () => NextResponse.json({ error: "not ready" }, { status: 503 });

/** The form's lists: city names and room sizes, no rates. docs says which papers are on the server, so the page promises only those. */
export async function GET() {
  if (!gharReady()) return notReady();
  startClock(); // after a restart the first visitor, or the deploy check, starts the WhatsApp clock
  return NextResponse.json({ ...formData(rules(), savings()), docs: GHAR_DOCS.map((_, i) => Boolean(docPath(i))) }, { headers: { "Cache-Control": "public, max-age=300" } });
}

/** Without a mobile number only the lower end comes back. With one, the lead is saved and the full range is given. No code is sent. */
export async function POST(req: Request) {
  if (!gharReady()) return notReady();
  const body = await req.json().catch(() => ({} as any)), a = cleanAnswers(body.a);
  if (!a) return NextResponse.json({ error: "bad answers" }, { status: 400 });
  // Many phones share one address on Indian mobile networks, so the limit is wide.
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  if (!(await hit(`ghar:${ip}`.slice(0, 190), 300, 3_600_000))) return NextResponse.json({ error: "too many" }, { status: 429 });
  const Q = quoteFor(rules(), a), S = savings();
  if (!Q.ok) return NextResponse.json({ ok: false });
  if (!body.mobile) return NextResponse.json(publicView(Q, S, false));
  const mobile = normalizePhone(body.mobile);
  if (!mobile) return NextResponse.json({ error: "bad mobile" }, { status: 400 });
  const lead = crypto.randomUUID();
  const lang = body.lang === "en" ? "en" : "hi", line = waLine(body.wa);
  await saveLead(lead, mobile, a, Q.low, Q.high, lang, "ghar-kharch", line, String(body.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || null);
  await rememberSource(req, lead);
  startChain(mobile, lead, line, lang);
  leadToMeta(req, body.ev, mobile);
  return NextResponse.json({ ...publicView(Q, S, true), lead });
}
