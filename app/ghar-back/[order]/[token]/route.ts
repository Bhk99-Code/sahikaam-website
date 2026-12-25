import { NextResponse } from "next/server";
import { validDownloadToken } from "@/lib/downloadToken";
import { SITE_URL } from "@/lib/env";
import { confirmGharOrder } from "@/lib/ghar/confirm";
import { hit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/**
 * Where Razorpay's own payment page sends a buyer back (lib/ghar/payPage.ts). Whether it is paid is asked from Razorpay, never taken from
 * the address. The buyer lands on the page they came from; which order it was is told to that page by a cookie of two minutes, so the
 * token stands in no address there.
 */
export async function GET(req: Request, { params }: { params: { order: string; token: string } }) {
  const to = `${SITE_URL}/${new URL(req.url).searchParams.get("p") === "long" ? "ghar-kharch-report" : "ghar-kharch"}`;
  const headers = new Headers({ Location: to, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" });
  if (validDownloadToken(params.order, params.token) && (await hit(`ghar-back:${params.order}`, 60, 3_600_000))) {
    const paid = await confirmGharOrder(params.order);
    headers.append("Set-Cookie", `ghar_back=${paid ? "paid" : "wait"}.${params.order}.${params.token}; Path=/; Max-Age=120; SameSite=Lax${SITE_URL.startsWith("https") ? "; Secure" : ""}`);
  }
  return new NextResponse(null, { status: 303, headers });
}
