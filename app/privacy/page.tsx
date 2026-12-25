import { chatOn } from "@/lib/whatsapp";
import type { Metadata } from "next";
import { Policy } from "@/components/Policy";
import { SUPPORT_EMAIL } from "@/lib/env";
import { metaServerOn } from "@/lib/meta";
import { monthRules } from "@/lib/pass";
import { passSettings } from "@/lib/passSettings";

export const metadata: Metadata = { title: "Privacy Policy" };

// The words about our server telling Meta show exactly while it does so (META_CAPI_TOKEN is set).
export const dynamic = "force-dynamic";

export default async function Privacy() {
  const monthly = await monthRules();
  const server = metaServerOn(), chat = chatOn(), pass = passSettings().on, passWa = passSettings().wa;
  return (
    <Policy title="Privacy Policy">
      <p className="text-[13px] text-fog">Last updated: 25 December 2026</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account:</b> your email address, used to sign you in.</li>
        <li><b>Orders:</b> what you bought, the amount, the date and the Razorpay payment/order ID.</li>
        <li><b>Reading:</b> the page you reached, so the book reopens where you left off.</li>
        {pass && <li><b>Passes:</b> your name, mobile number and email from the pass form{monthly && <>, and for the monthly pass its state and dates (started, charged, stopped)</>}. We send your pass details to your email{passWa && <> and, as the form says, to that number on WhatsApp; with it we keep the date and which wording you were shown. To stop the WhatsApp messages, reply STOP or write to {SUPPORT_EMAIL}</>}. Your number, or your email if you gave no number, stands lightly on the pages you read, so that copies can be traced.</li>}
        <li><b>House cost estimate:</b> the mobile number and the house details you enter, and your name if you buy the report. We may call or message you on that number about your estimate and report. If you tap “Use my location” there, your phone works out the nearest city itself; your location is not sent to us or kept.</li>
        <li><b>WhatsApp messages:</b> the estimate form says, right under the number box, that we send your budget and details of the report to you on WhatsApp when you enter your number and go on. A report you buy can come to you there too. With your number we keep the date and which wording you were shown, and whether a message arrived, was read, or its payment button was opened. To stop the messages at any time, reply STOP or write to {SUPPORT_EMAIL}.</li>
        {chat && <li><b>WhatsApp chat:</b> when you write to us on WhatsApp, an automatic assistant answers. We keep your WhatsApp number, the name on your WhatsApp profile and the answers you give about your house, up to 180 days after your last message, and with a budget or an order as described above. If you ask a question, our team reads it and gets a copy by email. Payment is made on Razorpay, never in the chat.</li>}
        <li><b>How the site is used:</b> the pages you open and what you do on them, through the tools named under “Cookies and tracking”.</li>
      </ul>
      <p>Card, UPI and bank details are collected by Razorpay and never reach our servers.</p>
      <h2>How we use it</h2>
      <ul>
        <li>To give you access to what you bought.</li>
        <li>To send messages about your sign-in, orders, payments and support requests.</li>
        <li>To work out your house cost estimate and contact you about it.</li>
        <li>To see whether our ads work, show them to people who may be interested, and make the site easier to use.</li>
        <li>To prevent piracy (only signed-in buyers can open a book).</li>
      </ul>
      <h2>Who we share it with</h2>
      <p>The providers that run the service: Razorpay (payments) and Hostinger (website hosting, database and email). If you gave your number under the WhatsApp line on the estimate form, your number and your estimate also go to WhatsApp (Meta), which delivers the messages. Meta (Facebook and Instagram) and Microsoft receive the data described under “Cookies and tracking”. We never sell your data.</p>
      <h2>Your rights</h2>
      <p>To see, correct or delete your data, write to {SUPPORT_EMAIL}.</p>
      <h2>Cookies and tracking</h2>
      <ul>
        <li><b>Sign-in cookie:</b> keeps you signed in.</li>
        <li><b>Our own visit counter:</b> a cookie with a random number, kept for 30 days, lets us count visitors and see which ad or website they came from. We keep the page opened, that source and whether it was a phone or a computer, on our own servers only (90 days on the website, longer in our own sales dashboard). We do not keep your IP address with it. If you ask for an estimate or buy, the source is noted with it. For a house report order we also note whether the payment window opened, was closed or failed, and the reason Razorpay gave.</li>
        <li><b>Meta Pixel:</b> tells Meta which pages you open and when you ask for a house estimate, start a payment or buy. Meta uses its own cookies for this and may link it to your Facebook or Instagram account. We use it to measure our ads and to choose who sees them.</li>
        {server && <li><b>From our server to Meta:</b> when you ask for a house estimate with your mobile number, or buy, our server also tells Meta, so that it is counted even if the Pixel is blocked. It sends your mobile number or email only in scrambled (hashed) form, which Meta can match with a number or email it already has. It also sends your IP address, your browser type, Meta’s cookie numbers if there are any, the page address, and for an order what you bought and the amount. For an order that is not paid, we delete the browser details kept for this after 7 days.</li>}
        <li><b>Microsoft Clarity:</b> records clicks, taps and scrolling on our pages, so that we can see where people get stuck.</li>
        <li><b>Saved on your phone or computer:</b> the link to a house report you bought, so that you can open it again. It stays in your browser.</li>
      </ul>
      <p>You can block or delete cookies in your browser settings, and change the ads you see in your Facebook or Instagram ad settings. The site still works without the Meta and Microsoft cookies.</p>
    </Policy>
  );
}
