import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { one } from "@/lib/db";
import { toPdf, withPicture } from "@/lib/ghar/server";

const HEAD = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

/** Owner only: the report a customer bought, from the copy kept with the order, made the same way as the customer's own download. */
export async function GET(_req: Request, { params }: { params: { order: string } }) {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404, headers: HEAD });
  const kept = await one<{ report_html: string | null }>(
    "SELECT l.report_html FROM house_leads l JOIN orders o ON o.id = l.order_id WHERE l.order_id = ? AND o.status = 'paid'", [params.order]);
  if (!kept?.report_html) return NextResponse.json({ error: "No report is kept for this order." }, { status: 404, headers: HEAD });
  const html = withPicture(kept.report_html), made = await toPdf(html);
  return made
    ? new NextResponse(made, { headers: { ...HEAD, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="SahiKaam-report-${params.order.replace(/[^a-z0-9-]/gi, "").slice(0, 8)}.pdf"` } })
    : new NextResponse(html, { headers: { ...HEAD, "Content-Type": "text/html; charset=utf-8" } });
}
