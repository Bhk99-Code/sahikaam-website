import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { longPageDir } from "@/lib/ghar/books";

/** Pictures of the sample report on the long page: hi-1.jpg to hi-4.jpg and en-1.jpg to en-4.jpg, from private storage. */
export async function GET(_req: Request, { params }: { params: { file: string } }) {
  const f = /^(hi|en)-[1-4]\.jpg$/.test(params.file) ? path.join(longPageDir(), params.file) : null;
  if (!f || !fs.existsSync(f)) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(await fs.promises.readFile(f), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" } });
}
