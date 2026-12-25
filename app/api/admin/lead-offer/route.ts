import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { normalizePhone } from "@/lib/auth";
import { noteHand, sendOffer } from "@/lib/ghar/waHand";

export const dynamic = "force-dynamic";
const NOTES = ["yes", "no", "undo", "own"] as const;

/** Owner only. action "send" writes to ONE person from SahiKaam's number; the others only note something. */
export async function POST(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404 });
  const b = await req.json().catch(() => null), note = NOTES.find((a) => a === b?.action);
  let r: { ok: true } | { error: string };
  if (b?.action === "send" && typeof b.lead === "string") r = await sendOffer(b.lead);
  else {
    const mobile = normalizePhone(b?.mobile);
    if (!note || !mobile) return NextResponse.json({ error: "bad request" }, { status: 400 });
    r = await noteHand(mobile, note);
  }
  return NextResponse.json(r, { status: "ok" in r ? 200 : 409 });
}
