import { NextResponse } from "next/server";
import { signInBuyer } from "@/lib/auth";
import { getUser } from "@/lib/data";
import { validDownloadToken } from "@/lib/downloadToken";
import { checkOrder, mayEnter } from "@/lib/pass";
import { hit } from "@/lib/rateLimit";

/** Asked by the page of a buyer who paid on Razorpay's own page and came back: is it paid? If so the books open here too. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})), id = String(b.id ?? "");
  if (!validDownloadToken(id, String(b.token ?? ""))) return NextResponse.json({ error: "no" }, { status: 403 });
  if (!(await hit(`pass-state:${id}`, 200, 600_000))) return NextResponse.json({ paid: false });
  const paid = await checkOrder(id).catch((e) => { console.error("pass state", e?.message); return false; });
  if (paid && !(await getUser())) { const who = await mayEnter(id); if (who) await signInBuyer(who); }
  return NextResponse.json({ paid });
}
