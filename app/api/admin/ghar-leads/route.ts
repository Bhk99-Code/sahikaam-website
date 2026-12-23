import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { all } from "@/lib/db";

/** Owner only: everyone who left a number on /ghar-kharch, newest first, as a spreadsheet file. */
export async function GET() {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404 });
  const rows = await all<any>("SELECT l.*, o.status AS pay FROM house_leads l LEFT JOIN orders o ON o.id = l.order_id ORDER BY l.created_at DESC LIMIT 5000");
  // a leading = + - @ would run as a formula in Excel, so it gets a quote in front
  const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const line = (r: any) => { const a = JSON.parse(r.answers); return [new Date(Number(r.created_at) + 19_800_000).toISOString().slice(0, 16).replace("T", " "), r.mobile, r.name, r.email, a.city, `${a.w}x${a.l}`, a.floors || "", a.beds, r.low, r.high, r.pay === "paid" ? "paid" : ""].map(cell).join(","); };
  const body = ["Time (IST),Mobile,Name,Email,City,Plot,Floors,Bedrooms,Low,High,Report", ...rows.map(line)].join("\n");
  return new NextResponse("\uFEFF" + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="ghar-kharch-numbers.csv"', "Cache-Control": "no-store" } });
}
