import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { normalizePhone } from "@/lib/auth";
import { saveCall } from "@/lib/ghar/calls";

const ACTIONS = ["press", "talked", "again", "cancel"] as const;

/** Owner only: notes a call made from the lead lists, and how it went. It writes to our own table and nowhere else. */
export async function POST(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404 });
  const b = await req.json().catch(() => null), mobile = normalizePhone(b?.mobile), action = ACTIONS.find((a) => a === b?.action);
  if (!mobile || !action) return NextResponse.json({ error: "bad request" }, { status: 400 });
  return (await saveCall(mobile, action)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
