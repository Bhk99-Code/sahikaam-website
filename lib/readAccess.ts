import "server-only";
import path from "path";
import { NextResponse } from "next/server";
import { getUser, ownsProduct, findProduct, pickEdition } from "@/lib/data";
import type { User } from "@/lib/auth";
import { passReads } from "@/lib/pass";

import { booksDir } from "@/lib/storage";

/** May open the book in the reader: bought it (or holds a bundle or the yearly pass), or has a running monthly pass. Bonus downloads ask ownsProduct alone. */
export const canRead = async (userId: string, slug: string) => (await ownsProduct(userId, slug)) || (await passReads(userId, slug));

/** Shared by the reader routes: signed in + owns the book + the file is inside BOOKS_DIR. */
export async function resolveBook(req: Request, slug: string):
  Promise<{ ok: true; user: User; file: string; lang: string; part: number } | { ok: false; res: NextResponse }> {
  const fail = (error: string, status: number) => ({ ok: false as const, res: NextResponse.json({ error }, { status }) });
  const user = await getUser();
  if (!user) return fail("login required", 401);
  const product = findProduct(slug);
  const q = new URL(req.url).searchParams;
  const part = Number(q.get("part") ?? 0);
  const edition = product ? pickEdition(product, q.get("lang")) : null;
  const fileName = edition?.parts?.length ? edition.parts[part]?.file : edition?.file_path;
  if (!product || !edition || !fileName) return fail("file not found", 404);
  if (!(await canRead(user.id, product.slug))) return fail("not purchased", 403);
  const base = booksDir();
  const file = path.resolve(base, fileName);
  if (!file.startsWith(path.resolve(base) + path.sep)) return fail("bad path", 400);
  return { ok: true, user, file, lang: edition.lang, part };
}
