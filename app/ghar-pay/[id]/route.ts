import { NextResponse } from "next/server";
import { downloadToken } from "@/lib/downloadToken";
import { one, run } from "@/lib/db";
import { SITE_URL } from "@/lib/env";
import { GHAR_PRICE, gharReady } from "@/lib/ghar/server";
import { nameOf } from "@/lib/ghar/waName";
import { startSale } from "@/lib/ghar/waSale";
import { hit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
const head = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
const find = (id: string) => (/^[\w-]{16}$/.test(id) ? one<{ id: string; who: string; mobile: string; lead_id: string }>("SELECT id, who, mobile, lead_id FROM wa_sent WHERE id = ?", [id]) : null);

/**
 * The payment button of our WhatsApp messages: straight on to Razorpay for this person's own house. The address is a random id that shows no number or name.
 * Opening the page changes nothing, because apps and Meta open links by themselves to look at them. The page then asks (POST) for the
 * payment link, and only that counts as "opened". The payment page takes this page's place, so "back" leads to WhatsApp and not round in a circle.
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!gharReady() || !(await find(params.id))) return new NextResponse(null, { status: 302, headers: { Location: `${SITE_URL}/ghar-kharch`, "Cache-Control": "no-store" } });
  const robot = /bot|crawl|spider|preview|facebookexternalhit|facebookcatalog|meta-external|^whatsapp/i.test(req.headers.get("user-agent") ?? "");
  return new NextResponse(`<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>SahiKaam</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><style>body{font:18px/1.6 Mukta,system-ui,sans-serif;color:#2b221c;background:#fff6ee;margin:0}main{max-width:30rem;margin:0 auto;padding:3rem 1.25rem}img{height:44px}h1{font-size:1.6rem;line-height:1.3}button{font:inherit;font-weight:700;width:100%;min-height:56px;border:0;border-radius:14px;background:#b83a0a;color:#fff}button:focus-visible{outline:3px solid #2b221c;outline-offset:3px}</style></head><body><main><img src="/ghar/logo.svg" alt="SahiKaam"><h1>आपके घर की पूरी रिपोर्ट, ₹${GHAR_PRICE}</h1><p id="p" role="status">पेमेंट का पेज खुल रहा है।</p><form method="post"><button id="b">₹${GHAR_PRICE} पेमेंट करें</button></form></main>${robot ? "" : `<script>
(function(){var p=document.getElementById('p'),b=document.getElementById('b'),busy=0;
function go(){if(busy)return;busy=1;b.disabled=true;p.textContent='पेमेंट का पेज खुल रहा है।';
fetch(location.href,{method:'POST',headers:{Accept:'application/json'}}).then(function(r){return r.json()}).then(function(j){if(!j.url)throw 0;location.replace(j.url)}).catch(function(){busy=0;b.disabled=false;p.textContent='पेमेंट का पेज अभी नहीं खुला। बटन दबाकर फिर कोशिश कीजिए।'})}
document.forms[0].addEventListener('submit',function(e){e.preventDefault();go()});
addEventListener('pageshow',function(e){if(e.persisted){busy=0;b.disabled=false}});go()})()
</script>`}</body></html>`, { headers: head });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const json = (req.headers.get("accept") ?? "").includes("application/json"), m = gharReady() ? await find(params.id) : null;
  const to = (url: string) => (json ? NextResponse.json({ url }) : new NextResponse(null, { status: 303, headers: { Location: url } }));
  const no = (status: number) => (json ? NextResponse.json({ error: "try again" }, { status }) : new NextResponse("पेमेंट का पेज अभी नहीं खुला। थोड़ी देर बाद WhatsApp से फिर खोलिए।", { status, headers: { "Content-Type": "text/plain; charset=utf-8" } }));
  if (!m) return no(404);
  if (!(await hit(`wa-open:${m.id}`, 20, 24 * 3_600_000))) return no(429);
  await run("UPDATE wa_sent SET opened_at = ? WHERE id = ? AND opened_at IS NULL", [Date.now(), m.id]);
  try {
    const r = await startSale(m.who, m.mobile, m.lead_id, await nameOf(m.mobile));
    if (r) return to("paid" in r ? `${SITE_URL}/ghar-paid/${r.paid}/${downloadToken(r.paid)}` : r.url);
  } catch (e: any) { console.error("wa pay page", e?.message); }
  return no(503);
}
