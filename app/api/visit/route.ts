import crypto from "crypto";
import { saveVisit } from "@/lib/dash";
import { hit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/** One opened page, told by public/visit.js. Always the same empty answer. */
export async function POST(req: Request) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  try {
    const raw = await req.text(), ip = (req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
    if (raw.length < 6000 && (await hit(`visit:${crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32)}`, 600, 3_600_000))) {
      const set = await saveVisit(req, JSON.parse(raw));
      if (set) headers.append("Set-Cookie", set);
    }
  } catch { /* a visit that cannot be counted is not a fault for the visitor */ }
  return new Response(null, { status: 204, headers });
}
