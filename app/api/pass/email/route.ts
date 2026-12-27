import { NextResponse } from "next/server";
import { normalizeEmail, signInBuyer } from "@/lib/auth";
import { getUser } from "@/lib/data";
import { ADMIN_EMAILS, SITE_URL } from "@/lib/env";
import { one, run } from "@/lib/db";
import { validDownloadToken } from "@/lib/downloadToken";
import { emailKey, PASS_SLUG } from "@/lib/pass";
import { mailWelcome, mailYear } from "@/lib/passMail";
import { hit } from "@/lib/rateLimit";

/**
 * A mistyped email, put right on the page after payment. Only by the buyer signed in here, for an account this very order made, within a day, while it has no password
 * and nothing else was ever paid with it. The links sent to the wrong address and anyone signed in through them stop working.
 */
export async function POST(req: Request) {
  const f = await req.formData(), id = String(f.get("id") ?? ""), token = String(f.get("token") ?? "");
  if (!validDownloadToken(id, token)) return NextResponse.json({ error: "no" }, { status: 403 });
  const back = (m: string) => NextResponse.redirect(new URL(`/pass/done/${id}/${token}?m=${m}#mail`, SITE_URL), 303);
  const email = normalizeEmail(f.get("email"));
  if (!email) return back("email");
  if (!(await hit(`pass-email:${id}`, 5, 86_400_000))) return back("no");
  const o = await one<{ user_id: string; product_slug: string; old: string | null; password_hash: string | null }>(
    "SELECT o.user_id, o.product_slug, u.email AS old, u.password_hash FROM orders o JOIN pass_orders p ON p.order_id = o.id JOIN users u ON u.id = o.user_id WHERE o.id = ? AND o.status = 'paid' AND p.fresh = 1 AND o.paid_at > ?", [id, Date.now() - 86_400_000]);
  if (!o || (await getUser())?.id !== o.user_id || o.password_hash || !o.old || ADMIN_EMAILS.includes(o.old) || ADMIN_EMAILS.includes(email)) return back("no");
  if (await one("SELECT id FROM orders WHERE user_id = ? AND status = 'paid' AND id <> ? LIMIT 1", [o.user_id, id])) return back("no");
  if (email !== o.old) {
    if (await one("SELECT id FROM users WHERE email = ? AND id <> ?", [email, o.user_id])) return back("taken");
    try { await run("UPDATE users SET email = ? WHERE id = ?", [email, o.user_id]); } catch { return back("taken"); }
    await run("UPDATE pass_subs SET email_key = ? WHERE id = ?", [emailKey(email), id]);
    await run("DELETE FROM magic_links WHERE user_id = ?", [o.user_id]);
    await run("DELETE FROM sessions WHERE user_id = ?", [o.user_id]);
    await signInBuyer(o.user_id);
  }
  const s = o.product_slug === PASS_SLUG ? await one<any>("SELECT * FROM pass_subs WHERE id = ?", [id]) : null;
  if (s) mailWelcome({ ...s, first_amount: Number(s.first_amount), monthly: Number(s.monthly), paid_until: Number(s.paid_until) }); else mailYear(o.user_id, id);
  return back("saved");
}
