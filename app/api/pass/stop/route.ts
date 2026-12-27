import { NextResponse } from "next/server";
import { getUser } from "@/lib/data";
import { SITE_URL } from "@/lib/env";
import { stopMonthly } from "@/lib/pass";

/** The stop button in Account. A plain form, so that it works in any browser. The session cookie is SameSite=Lax: another site cannot press it. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/account", SITE_URL), 303);
  const f = await req.formData().catch(() => null), r = await stopMonthly(user.id, "buyer");
  return NextResponse.redirect(new URL(`/account?pass=${r ? (r.sure ? "stopped" : "stopping") : "none"}${f?.get("lang") === "en" ? "&lang=en" : ""}#pass`, SITE_URL), 303);
}
