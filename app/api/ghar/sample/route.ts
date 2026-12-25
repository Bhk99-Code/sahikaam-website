import { NextRequest, NextResponse } from "next/server";
import { gharReady, sampleSlides } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";

/** The sliding sample on the landing page: the full report of one made-up house, never of the visitor's own. */
export async function GET(req: NextRequest) {
  if (!gharReady()) return NextResponse.json({ error: "not found" }, { status: 404 });
  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "hi";
  return new NextResponse(sampleSlides(lang), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" } });
}
