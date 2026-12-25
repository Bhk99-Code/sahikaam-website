import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/env";
import { gharReady, samplePage } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";

/** Four sample pages of a made-up house's report: the link in the WhatsApp message the owner sends. */
export async function GET() {
  if (!gharReady()) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(samplePage(SITE_URL), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" } });
}
