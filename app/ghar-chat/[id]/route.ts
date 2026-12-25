import { NextResponse } from "next/server";
import { formFor } from "@/lib/ghar/waChat";
import { gharReady, rules, text } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";
const head = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

/** All questions of the WhatsApp chat on one page (lib/ghar/chat-form.html). The address is a random id; it shows the house answers, never a number or a name. */
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const f = gharReady() ? await formFor(params.id) : null;
  if (!f) return new NextResponse('<!DOCTYPE html><html lang="hi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SahiKaam</title><p style="font:18px/1.6 sans-serif;padding:2rem 1.25rem">यह लिंक पुराना हो गया है। WhatsApp पर Hi लिखिए, नया लिंक मिल जाएगा।</p></html>', { status: 404, headers: head });
  const o = rules().rooms, data = JSON.stringify({ a: f.a, mob: f.mob, rooms: [o.bed.options, o.master.options] }).replace(/</g, "\\u003c");
  return new NextResponse(text("chat-form.html").replace("/*form*/null", () => data), { headers: head });
}
