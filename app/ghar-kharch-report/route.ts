import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { GET as shortPage } from "@/app/ghar-kharch/route";
import { booksOffer, longPageDir } from "@/lib/ghar/books";
import { GHAR_PRICE } from "@/lib/ghar/server";

export const dynamic = "force-dynamic";
const closed = () => new NextResponse("This page is not open yet.", { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/**
 * The long, detailed page: same form, estimate and payment as /ghar-kharch, plus the books as an add-on. Its index.html is in private
 * storage (it shows the rates of one example house). Payment and pixel tags are taken from the short page, so both always load the same.
 */
export async function GET() {
  const file = path.join(longPageDir(), "index.html"), short = await shortPage();
  if (!short.ok || !fs.existsSync(file)) return closed();
  const s = await short.text(), a = s.indexOf("<script>window.GHAR="), b = s.indexOf("</head>");
  if (a < 0 || b < a) return closed();
  // The page's payment step must know how to ask for the books order; without that the report is sold alone.
  const canAdd = fs.readFileSync(path.join(process.cwd(), "public", "ghar", "landing.js"), "utf8").includes("GHAR_EXT");
  const books = `<script>window.GHAR_BOOKS=${JSON.stringify(canAdd ? booksOffer() : null)}</script>`;
  // One wording for both pages: the step with the number, the WhatsApp line and the name comes whole from the short page, which has no savings box and no name at the payment.
  const gate = s.match(/<form id="gate"[\s\S]*?<\/form>/)?.[0];
  const list = s.match(/<div class="sheet" id="list">[\s\S]*?<\/ul><p[^>]*><\/p><\/div>/)?.[0];
  if (!gate || !list) return closed();
  let own = fs.readFileSync(file, "utf8").replace('<ul id="sheet" hidden></ul>', "").replace(/(<p class="lab" data-t="yours">)[^<]*(<\/p>\s*<p class="big" id="range"><\/p>)/, '$1आपके घर का बजट$2<p data-t="r_more">पूरा जोड़ और एक-एक चीज़ का हिसाब रिपोर्ट में है।</p>').replace(/(data-t="st2">)[^<]*/, "$1आपके घर का बजट");
  // After the budget comes the list with its open counts, then the choice and the payment. The pages from the example report follow below.
  const r = own.indexOf('<section class="sec" id="report">'), t = own.indexOf('<section class="sec tint" id="take">'), q = own.indexOf('<section class="sec" id="faq">');
  if (r > 0 && t > r && q > t) own = own.slice(0, r) + own.slice(t, q) + own.slice(r, t) + own.slice(q);
  own = own.replace(/(<section class="sec tint" id="take">[\s\S]*?)(<div class="opts")/, (_, a, b) => a + list + b);
  const html = own.replace(/<!--sample-->[\s\S]*?<!--\/sample-->/g, "")
    .replace(/<meta name="claude:search"[^>]*>/, '<meta name="description" content="घर बनाने का मोटा खर्च मुफ़्त में देखिए। पूरी रिपोर्ट में सीमेंट, सरिया, ईंट और हर चीज़ की गिनती, रेट और रकम।">')
    .replace(/(href|src)="(full\.css|logo\.svg|(?:words|words-full|cities|landing|full)\.js|book[1-7]\.jpg|house\.webp)"/g, '$1="/ghar/$2"')
    .replace(/<form id="gate"[\s\S]*?<\/form>/, () => gate).replace(/<div class="save">[\s\S]*?<\/div>/, "").replace(/<div class="f"><label for="nm"[\s\S]*?<\/div>/g, (x) => (x.includes("p_name") ? "" : x))
    .replace(/₹1,498/g, `₹${(GHAR_PRICE + (booksOffer()?.price ?? 0)).toLocaleString("en-IN")}`).replace(/₹499/g, `₹${GHAR_PRICE}`) // its file was written when the report cost ₹499
    .replace("</head>", () => s.slice(a, b) + books + "</head>");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
