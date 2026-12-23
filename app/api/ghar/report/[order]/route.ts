import fs from "fs";
import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { hit } from "@/lib/rateLimit";
import { validDownloadToken } from "@/lib/downloadToken";
import { docPath, GHAR_DOCS, GHAR_SLUG, leadByOrder, toPdf, withPicture } from "@/lib/ghar/server";

const HEAD = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
const pdf = (b: BodyInit, name: string) => new NextResponse(b, { headers: { ...HEAD, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"` } });

/** The bought report: GET /api/ghar/report/<order>?t=<token>, and &f=1..4 for the papers that go with it. Paid orders only, no login. */
export async function GET(req: Request, { params }: { params: { order: string } }) {
  const q = new URL(req.url).searchParams;
  if (!validDownloadToken(params.order, q.get("t") ?? "")) return NextResponse.json({ error: "This link is not valid." }, { status: 403 });
  if (!(await hit(`ghar-dl:${params.order}`, 60, 3_600_000))) return NextResponse.json({ error: "Too many downloads. Please try again later." }, { status: 429 });
  const order = await one<{ product_slug: string; status: string }>("SELECT product_slug, status FROM orders WHERE id = ?", [params.order]);
  if (order?.status !== "paid" || order.product_slug !== GHAR_SLUG) return NextResponse.json({ error: "Payment not confirmed yet. Please wait a moment and refresh." }, { status: 402 });
  if (q.get("f")) {
    const i = Number(q.get("f")) - 1, file = docPath(i);
    return file ? pdf(await fs.promises.readFile(file), "SahiKaam-" + GHAR_DOCS[i].file) : NextResponse.json({ error: "file not available" }, { status: 404 });
  }
  const kept = (await leadByOrder(params.order))?.report_html;
  if (!kept) return NextResponse.json({ error: "report not found" }, { status: 404 });
  const html = withPicture(kept), made = await toPdf(html);
  // If the PDF maker is down the buyer still gets the whole report, as a page.
  return made ? pdf(made, "SahiKaam-ghar-kharch-report.pdf") : new NextResponse(html, { headers: { ...HEAD, "Content-Type": "text/html; charset=utf-8" } });
}
