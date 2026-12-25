import { NextResponse } from "next/server";
import { GHAR_PRICE, gharReady, SHORT_PRICE, text } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";

/** Ad landing page. One plain HTML page (lib/ghar/index.html) with its own style; the sums are done by /api/ghar/estimate. */
export async function GET() {
  if (!gharReady()) return new NextResponse("This page is not open yet.", { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  const pixel = (process.env.NEXT_PUBLIC_FB_PIXEL_ID || "").replace(/\D/g, ""), key = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const tags = `<script>window.GHAR=${JSON.stringify({ key }).replace(/</g, "\\u003c")};window.GHAR_PRICE=${JSON.stringify({ full: GHAR_PRICE, short: SHORT_PRICE })}</script><script src="/visit.js" async></script><script src="https://checkout.razorpay.com/v1/checkout.js" async></script>` +
    (pixel ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');</script>` : "");
  const html = text("index.html").replace(/<!--sample-->[\s\S]*?<!--\/sample-->/g, "").replace(/<meta name="claude:search"[^>]*>/, '<meta name="description" content="10 आसान सवालों के जवाब दीजिए और घर बनाने का मोटा खर्च मुफ़्त में देखिए।">')
    .replace(/(href|src)="(style\.css|wide\.css|logo\.svg|words\.js|cities\.js|landing\.js)"/g, '$1="/ghar/$2"').replaceAll("{full}", String(GHAR_PRICE)).replaceAll("{short}", String(SHORT_PRICE)).replace("</head>", tags + "</head>");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
