import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { GET as shortPage } from "@/app/ghar-kharch/route";
import { booksOffer, longPageDir } from "@/lib/ghar/books";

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
  const html = fs.readFileSync(file, "utf8").replace(/<!--sample-->[\s\S]*?<!--\/sample-->/g, "")
    .replace(/<meta name="claude:search"[^>]*>/, '<meta name="description" content="घर बनाने का मोटा खर्च मुफ़्त में देखिए। पूरी रिपोर्ट में सीमेंट, सरिया, ईंट और हर चीज़ की गिनती, रेट और रकम।">')
    .replace(/(href|src)="((?:style|wide|full)\.css|logo\.svg|(?:words|words-full|cities|landing|full)\.js|book[1-7]\.jpg)"/g, '$1="/ghar/$2"')
    .replace('src="house.jpg"', 'src="/home/house.jpg"').replace("</head>", () => s.slice(a, b) + books + "</head>");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
