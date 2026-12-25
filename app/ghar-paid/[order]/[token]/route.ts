import { NextResponse } from "next/server";
import { validDownloadToken } from "@/lib/downloadToken";
import { confirmGharOrder } from "@/lib/ghar/confirm";
import { lastSaleOf, lookNow, readyOn, reportLink, windowOpen } from "@/lib/ghar/waSale";
import { ourNumber } from "@/lib/whatsapp";
import { one } from "@/lib/db";
import { SHORT_SLUG } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";

/** Where Razorpay sends a buyer back after a payment link from a WhatsApp chat. The report goes into the chat; here it can be opened too. */
export async function GET(_: Request, { params }: { params: { order: string; token: string } }) {
  if (!validDownloadToken(params.order, params.token)) return new NextResponse("This link is not valid.", { status: 403 });
  const paid = await confirmGharOrder(params.order);
  if (paid) lookNow();
  // Into the chat only if WhatsApp lets us write there now. Otherwise it is opened here, and one word from them brings it into the chat too.
  const sale = await lastSaleOf(params.order), chat = Boolean(sale) && (Boolean(sale!.sent_at) || (await windowOpen(sale!.who))), ours = paid && sale && !chat ? await ourNumber() : "", coming = ours && (await readyOn(sale!.who));
  const short = (await one<{ product_slug: string }>("SELECT product_slug FROM orders WHERE id = ?", [params.order]))?.product_slug === SHORT_SLUG;
  const body = paid && !chat
    ? `<h1>पेमेंट मिल गया, धन्यवाद</h1><p>${short ? "आपके घर के ढाँचे के सामान की रिपोर्ट" : "आपके घर की पूरी रिपोर्ट"} तैयार है। खोलकर अपने फ़ोन में सहेज लीजिए।</p><p><a class="b" href="${reportLink(params.order)}">रिपोर्ट खोलिए</a></p>${coming ? "<p>यही रिपोर्ट WhatsApp पर भी भेज रहे हैं। कुछ मिनट में न आए, तो नीचे का बटन दबाइए।</p>" : ""}${ours ? `<p><a class="b w" href="https://wa.me/${ours}?text=${encodeURIComponent("मेरी रिपोर्ट भेजिए")}">WhatsApp पर भी मँगाइए</a></p>` : ""}`
    : paid ? `<h1>पेमेंट मिल गया, धन्यवाद</h1><p>आपके घर की पूरी रिपोर्ट WhatsApp पर भेज रहे हैं। यह पेज बंद करके अपनी चैट में देखिए।</p><p><a href="${reportLink(params.order)}">रिपोर्ट यहाँ भी खोल सकते हैं</a></p>`
    : `<h1>पेमेंट अभी नहीं दिखा</h1><p>बैंक से आने में कुछ मिनट लग सकते हैं। पेमेंट दिखते ही रिपोर्ट WhatsApp पर अपने आप आ जाएगी।</p><p><a href="">फिर से देखिए</a></p>`;
  return new NextResponse(`<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>SahiKaam</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><style>body{font:18px/1.6 Mukta,system-ui,sans-serif;color:#2b221c;background:#fff6ee;margin:0}main{max-width:30rem;margin:0 auto;padding:3rem 1.25rem}img{height:44px}h1{font-size:1.6rem;line-height:1.3}a{color:#b83a0a;font-weight:700}.b{display:block;text-align:center;padding:14px;border-radius:14px;background:#b83a0a;color:#fff;text-decoration:none}.w{background:#fff;color:#b83a0a;box-shadow:inset 0 0 0 2px #b83a0a}</style></head><body><main><img src="/ghar/logo.svg" alt="SahiKaam">${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
