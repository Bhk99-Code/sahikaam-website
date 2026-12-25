import { NextResponse } from "next/server";
import { feed, signedByDashboard } from "@/lib/dash";

export const dynamic = "force-dynamic";

/** Read only, for the owner's dashboard server (lib/dash.ts). To anyone else this address does not exist. */
export async function GET(req: Request) {
  if (!signedByDashboard(req)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const after = Number(new URL(req.url).searchParams.get("after"));
  return NextResponse.json(await feed(Number.isInteger(after) && after > 0 ? after : 0), { headers: { "Cache-Control": "private, no-store" } });
}
