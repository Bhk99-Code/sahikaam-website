import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { all } from "@/lib/db";
import { downloadToken } from "@/lib/downloadToken";
import { SITE_URL } from "@/lib/env";
import { broadcastRows } from "@/lib/ghar/broadcast";

/** Owner only: everyone who left a number on /ghar-kharch, newest first, as a spreadsheet file. A buyer who lost the report can be sent the link in the last column. */
export async function GET(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404 });
  // ?for=broadcast: the file the dashboard's Broadcasts page takes. No mark in front of the first column's name, or it would not be found.
  if (new URL(req.url).searchParams.get("for") === "broadcast") {
    const day = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
    return new NextResponse(["phone,var1,var2,var3", ...(await broadcastRows()).map((r) => r.join(","))].join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="broadcast-${day}.csv"`, "Cache-Control": "no-store" } });
  }
  const rows = await all<any>("SELECT l.*, o.status AS pay, o.amount AS paid_amount FROM house_leads l LEFT JOIN orders o ON o.id = l.order_id ORDER BY l.created_at DESC LIMIT 5000");
  // a leading = + - @ would run as a formula in Excel, so it gets a quote in front
  const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const line = (r: any) => { const a = JSON.parse(r.answers); return [new Date(Number(r.created_at) + 19_800_000).toISOString().slice(0, 16).replace("T", " "), r.mobile, r.name, a.city, `${a.w}x${a.l}`, a.floors ? (a.floors > 1 ? `G+${a.floors - 1}` : "G") : "", a.beds, (a.extras ?? []).join(" "), r.low, r.high, r.pay === "paid" ? `${SITE_URL}/api/ghar/report/${r.order_id}?t=${downloadToken(r.order_id)}` : "", r.source === "whatsapp" ? "WhatsApp" : "Website", r.pay === "paid" ? r.paid_amount : ""].map(cell).join(","); };
  const body = ["Time (IST),Mobile,Name,City,Plot,Floors,Bedrooms,Extras,Low,High,Bought report,From,Paid", ...rows.map(line)].join("\n");
  return new NextResponse("\uFEFF" + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="ghar-kharch-numbers.csv"', "Cache-Control": "no-store" } });
}
