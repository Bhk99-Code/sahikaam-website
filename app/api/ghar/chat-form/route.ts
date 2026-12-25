import { NextResponse } from "next/server";
import { formDone } from "@/lib/ghar/waChat";
import { cleanAnswers, gharReady } from "@/lib/ghar/server";
import { hit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The one-page form of a WhatsApp chat comes back: the budget goes into that chat, and to the page too. */
export async function POST(req: Request) {
  if (!gharReady()) return no("not ready", 503);
  const b = await req.json().catch(() => ({} as any)), a = cleanAnswers(b?.a), id = String(b?.id ?? "").slice(0, 64);
  if (!a) return no("bad answers", 400);
  if (!(await hit(`wa-form:${id}`, 20, 3_600_000))) return no("too many", 429);
  const r = await formDone(id, a, b.mobile);
  return "error" in r ? no(r.error, r.error === "old" ? 404 : 400) : NextResponse.json(r);
}
