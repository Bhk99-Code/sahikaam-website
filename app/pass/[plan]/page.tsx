import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { getAdmin } from "@/lib/admin";
import { one } from "@/lib/db";
import { getUser } from "@/lib/data";
import { isRazorpayConfigured } from "@/lib/env";
import { addMonths, termsFor, type Terms } from "@/lib/pass";
import { monthOn, passSettings, yearPrice } from "@/lib/passSettings";
import { day, EN as w } from "@/lib/passWords";
import { PassForm } from "./PassForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pass", robots: { index: false } };

/** The one step before payment: name, mobile, email. */
export default async function PassFormPage({ params }: { params: { plan: string } }) {
  if (params.plan !== "year" && params.plan !== "month") notFound();
  const plan = params.plan, s = passSettings(), now = Date.now();
  if (!s.on || (plan === "month" && !monthOn(s) && !(await getAdmin()))) redirect("/book/all-access");
  const user = await getUser();
  const me = user ? await one<{ name: string | null; whatsapp: string | null }>("SELECT name, whatsapp FROM users WHERE id = ?", [user.id]) : null;
  const mobile = (me?.whatsapp ?? user?.phone ?? "").replace(/^\+91/, "");
  const t = await termsFor(user?.id ?? null, user?.email ?? "-", mobile ? `+91${mobile.replace(/\D/g, "").slice(-10)}` : "-");
  const block = "block" in t && (t.block === "year" || plan === "month") ? t : null;
  const terms: Terms = "block" in t ? { first: s.first, monthly: s.monthly, next: addMonths(now, 1), back: false, until: null } : t;
  return (
    <div className="container-x max-w-md py-4 md:py-10">
      <Link href="/book/all-access" className="inline-flex items-center gap-1 text-[15px] font-semibold text-fog hover:text-cream"><Icon name="back" size={18} /> {w.back}</Link>
      <h1 className="mt-1.5 font-display text-[28px] font-extrabold leading-tight text-cream">{w.form[plan]}</h1>
      {block ? (
        <div className="card mt-6 p-6">
          <p className="text-[17px] font-semibold text-cream">{block.block === "year" ? w.hasYear : w.running(day(block.until ?? now, "en"))}</p>
          <Link href="/library" className="btn-primary mt-4 w-full">{w.open}</Link>
        </div>
      ) : (
        <PassForm plan={plan} me={{ name: me?.name ?? "", mobile, email: user?.email ?? "" }} terms={terms} price={yearPrice(s, now)} wa={s.wa} ready={isRazorpayConfigured} keyId={process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? ""} />
      )}
    </div>
  );
}
