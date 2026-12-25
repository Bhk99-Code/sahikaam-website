import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getProduct, getUser, ownsProduct, bundleCovers } from "@/lib/data";
import { BookCover } from "@/components/BookCover";
import { Icon } from "@/components/Icon";
import { CheckoutClient } from "./CheckoutClient";
import { GuestCheckoutClient } from "./GuestCheckoutClient";
import { accessLabel, rupees, TYPE_LABEL } from "@/lib/format";
import { isRazorpayConfigured, SUPPORT_WHATSAPP } from "@/lib/env";
import { featuredCoupon } from "@/lib/pricing";
import { passSettings } from "@/lib/passSettings";
import { PixelInitiateCheckout } from "@/components/PixelEvents";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage({ params }: { params: { slug: string } }) {
  const product = await getProduct(params.slug);
  if (!product) notFound();
  if (product.slug === "all-access" && passSettings().on) redirect("/pass/year"); // the passes have their own form
  const user = await getUser();
  const isDownload = product.type === "download";
  const allowCoupon = !product.no_coupon;
  const backHref = isDownload ? `/wallpaper/${product.slug}` : `/book/${product.slug}`;
  const subline = isDownload ? "Instant download right after payment · no login needed" : `Hindi + English · ${accessLabel(product.access_days)}`;
  // Not signed in: a "Buy now" click goes straight here — a guest pays with just an email or
  // WhatsApp number and gets a one-tap sign-in link afterward (lib/grant.ts), instead of being
  // sent away to /login first. Someone who already has an account still signs in at /login
  // themselves whenever they want (nav bar, /library, etc.) — that flow is unchanged.
  if (!user) {
    return (
      <div className="container-x max-w-2xl py-8 md:py-14">
        <Link href={backHref} className="inline-flex items-center gap-1 text-[14px] font-semibold text-fog hover:text-cream">
          <Icon name="back" size={18} /> Back
        </Link>
        <h1 className="mt-4 font-display text-[32px] font-extrabold tracking-tight text-cream">Checkout</h1>
        <PixelInitiateCheckout slug={product.slug} name={product.title} price={product.price} />
        <div className="card mt-6 flex items-center gap-4 p-4">
          <BookCover product={product} size="sm" covers={product.type === "bundle" ? bundleCovers(product) : []} />
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: product.accent }}>{TYPE_LABEL[product.type]}</span>
            <span className="font-bold leading-snug text-cream">{product.title}</span>
            <span className="text-[13px] text-fog">{subline}</span>
          </div>
          <span className="font-display text-[20px] font-extrabold text-cream">{rupees(product.price)}</span>
        </div>
        <GuestCheckoutClient
          slug={product.slug}
          title={product.title}
          price={product.price}
          ready={isRazorpayConfigured}
          keyId={process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? ""}
          whatsapp={SUPPORT_WHATSAPP}
          offerCode={allowCoupon ? featuredCoupon()?.code ?? "" : ""}
          allowCoupon={allowCoupon}
          isDownload={isDownload}
        />
        <p className="mt-6 text-center text-[13px] text-fog">
          Already have an account? <Link href={`/login?next=/checkout/${product.slug}`} className="font-semibold text-saffron-400">Sign in</Link>
        </p>
      </div>
    );
  }
  if (await ownsProduct(user.id, product.slug)) redirect("/library");

  return (
    <div className="container-x max-w-2xl py-8 md:py-14">
      <Link href={backHref} className="inline-flex items-center gap-1 text-[14px] font-semibold text-fog hover:text-cream">
        <Icon name="back" size={18} /> Back
      </Link>
      <h1 className="mt-4 font-display text-[32px] font-extrabold tracking-tight text-cream">Checkout</h1>
      <PixelInitiateCheckout slug={product.slug} name={product.title} price={product.price} />
      <div className="card mt-6 flex items-center gap-4 p-4">
        <BookCover product={product} size="sm" covers={product.type === "bundle" ? bundleCovers(product) : []} />
        <div className="flex flex-1 flex-col gap-1">
          <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: product.accent }}>{TYPE_LABEL[product.type]}</span>
          <span className="font-bold leading-snug text-cream">{product.title}</span>
          <span className="text-[13px] text-fog">{subline}</span>
        </div>
        <span className="font-display text-[20px] font-extrabold text-cream">{rupees(product.price)}</span>
      </div>
      <CheckoutClient
        slug={product.slug}
        title={product.title}
        price={product.price}
        email={user.email ?? ""}
        phone={user.phone ?? ""}
        ready={isRazorpayConfigured}
        keyId={process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? ""}
        whatsapp={SUPPORT_WHATSAPP}
        offerCode={allowCoupon ? featuredCoupon()?.code ?? "" : ""}
        allowCoupon={allowCoupon}
        isDownload={isDownload}
      />
    </div>
  );
}
