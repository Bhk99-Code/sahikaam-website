import type { Metadata } from "next";
import { Policy } from "@/components/Policy";
import { BUSINESS } from "@/lib/business";
import { SUPPORT_EMAIL } from "@/lib/env";
import { monthRules } from "@/lib/pass";
import { passSettings } from "@/lib/passSettings";
import { rs } from "@/lib/passWords";

export const metadata: Metadata = { title: "Terms & Conditions" };

// The passes show here while they are on sale.
export const dynamic = "force-dynamic";

export default async function Terms() {
  const s = passSettings(), month = await monthRules();
  return (
    <Policy title="Terms & Conditions">
      <p className="text-[13px] text-fog">Last updated: {BUSINESS.updated}</p>
      <p>This website is operated under the SahiKaam brand by {BUSINESS.legalName} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By using the website or buying a product you agree to these terms.</p>
      <h2>1. Products</h2>
      <p>We sell digital ebooks and bundles. Nothing is shipped. After purchase, the product is available to read online in &ldquo;My library&rdquo; in your account.</p>
      <h2>2. Your account</h2>
      <p>You are responsible for keeping access to your email secure. An account is for one person only; sharing an account is not allowed and may lead to access being removed.</p>
      <h2>3. Licence and copyright</h2>
      <ul>
        <li>All content is the copyright of SahiKaam. You receive a licence for personal, non-commercial use only.</li>
        <li>Copying the content, sharing screenshots or recordings, reselling or publishing it is not allowed.</li>
        <li>The reader blocks copying, printing and screenshots where the device allows it.</li>
      </ul>
      <h2>4. Prices and payment</h2>
      <p>All prices are in Indian Rupees (INR) and include applicable taxes. Payments are processed by Razorpay; we never store your card or bank details.</p>
      {(s.on || month) && (
        <>
          <h2>Passes</h2>
          <ul>
            <li><b>1 year pass:</b> one payment opens every ebook for one year, with the Excel tools and PDF kits. It ends by itself. There is no automatic payment.</li>
            {month && <><li><b>Monthly pass:</b> opens every ebook to read on this website. The first month costs {rs(s.first)}, paid when you sign up. From the second month {rs(s.monthly)} is taken automatically every month from the UPI account or card you approved. The first-month price is given once per person. Excel tools and PDF kits are not included.</li>
            <li><b>Stopping:</b> press &ldquo;Stop the pass&rdquo; in your account at any time, without writing to us. Nothing more is taken, and you can read until the end of the month you have paid for.</li>
            <li><b>If a payment fails:</b> Razorpay tries again over the next few days while your books stay open. If it still fails, the pass ends.</li>
            <li><b>Price changes:</b> a running monthly pass keeps the price it was started with.</li></>}
            <li>Books you bought on their own stay yours when a pass ends.</li>
          </ul>
        </>
      )}
      <h2>5. Information disclaimer</h2>
      <p>Our products provide educational information. They are not legal, financial or investment advice. Do your own research and consult a professional before starting any business. We are not responsible for any loss.</p>
      <h2>6. Refunds</h2>
      <p>Refunds follow our <a href="/refund-policy">Refund &amp; Cancellation Policy</a>.</p>
      <h2>7. Governing law</h2>
      <p>These terms are governed by the laws of India, and any dispute falls under the jurisdiction of the Indian courts.</p>
      <h2>8. Contact</h2>
      <p>{SUPPORT_EMAIL}</p>
    </Policy>
  );
}
