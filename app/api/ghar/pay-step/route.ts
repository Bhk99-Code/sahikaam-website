import { savePayStep } from "@/lib/ghar/paySteps";

export const dynamic = "force-dynamic";

/** One note about the payment window of an order, told by public/ghar/landing.js with that order's own token. Always the same empty answer. */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length < 2000) await savePayStep(req, JSON.parse(raw));
  } catch { /* a note that cannot be kept is not a fault for the buyer */ }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
