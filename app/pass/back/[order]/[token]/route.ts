import { NextResponse } from "next/server";
import { signInBuyer } from "@/lib/auth";
import { getUser } from "@/lib/data";
import { validDownloadToken } from "@/lib/downloadToken";
import { SITE_URL } from "@/lib/env";
import { checkOrder, mayEnter } from "@/lib/pass";

export const dynamic = "force-dynamic";
/** Razorpay's own payment page (yearly pass inside Facebook or Instagram) sends the buyer back here. */
export async function GET(_req: Request, { params }: { params: { order: string; token: string } }) {
  if (!validDownloadToken(params.order, params.token)) return NextResponse.redirect(new URL("/book/all-access", SITE_URL), 303);
  if ((await checkOrder(params.order).catch(() => false)) && !(await getUser())) { const who = await mayEnter(params.order); if (who) await signInBuyer(who); }
  return NextResponse.redirect(new URL(`/pass/done/${params.order}/${params.token}`, SITE_URL), 303);
}
