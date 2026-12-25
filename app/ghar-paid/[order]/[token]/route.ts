import { NextResponse } from "next/server";
import { validDownloadToken } from "@/lib/downloadToken";
import { confirmGharOrder } from "@/lib/ghar/confirm";
import { lookNow, reportLink } from "@/lib/ghar/waSale";

export const dynamic = "force-dynamic";

/** Where Razorpay sends a buyer back after a payment link from a WhatsApp chat. The report goes into the chat; here it can be opened too. */
export async function GET(_: Request, { params }: { params: { order: string; token: string } }) {
  if (!validDownloadToken(params.order, params.token)) return new NextResponse("This link is not valid.", { status: 403 });
  const paid = await confirmGharOrder(params.order);
  if (paid) lookNow();
  const body = paid
    ? `<h1>पेमेंट मिल गया, धन्यवाद</h1><p>आपके घर की पूरी रिपोर्ट WhatsApp पर भेज रहे हैं। यह पेज बंद करके अपनी चैट में देखिए।</p><p><a href="${reportLink(params.order)}">रिपोर्ट यहाँ भी खोल सकते हैं</a></p>`
    : `<h1>पेमेंट अभी नहीं दिखा</h1><p>बैंक से आने में कुछ मिनट लग सकते हैं। पेमेंट दिखते ही रिपोर्ट WhatsApp पर अपने आप आ जाएगी।</p><p><a href="">फिर से देखिए</a></p>`;
  return new NextResponse(`<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>SahiKaam</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><style>body{font:18px/1.6 Mukta,system-ui,sans-serif;color:#2b221c;background:#fff6ee;margin:0}main{max-width:30rem;margin:0 auto;padding:3rem 1.25rem}img{height:44px}h1{font-size:1.6rem;line-height:1.3}a{color:#b83a0a;font-weight:700}</style></head><body><main><img src="/ghar/logo.svg" alt="SahiKaam">${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
