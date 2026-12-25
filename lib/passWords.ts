/** The words of the two passes. Plain text only. */
export type Lang = "hi" | "en";
export const langOf = (v: unknown): Lang => (v === "en" ? "en" : "hi");
const IST = "Asia/Kolkata";
export const rs = (n: number) => "₹" + n.toLocaleString("en-IN");
export const day = (t: number, l: Lang) => new Date(t).toLocaleDateString(l === "hi" ? "hi-IN-u-nu-latn" : "en-IN", { timeZone: IST, day: "numeric", month: "long", year: "numeric" });
export const clockTime = (t: number, l: Lang) => {
  const [h, m] = new Date(t).toLocaleTimeString("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit" }).split(":").map(Number), h12 = h % 12 || 12, mm = String(m).padStart(2, "0");
  return l === "hi" ? `${h < 4 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात"} ${h12}:${mm} बजे` : `${h12}:${mm} ${h < 12 ? "AM" : "PM"}`;
};

/** Shelf and account, in both languages. The words of the pass page, its form and the page after payment stand in EN below: English only, and few. */
export const W = {
  hi: {
    other: "English", monthName: "महीने का पास", yearName: "1 साल का पास",
    st: { live: "चालू", pending: "कटौती रुकी है", paused: "UPI ऐप में रोका हुआ", stopped: "बंद किया हुआ", failed: "पैसे नहीं कटे", done: "पूरा हुआ" } as Record<string, string>,
    openTill: (d: string) => `किताबें ${d} तक खुली हैं।`,
    closedOn: (d: string) => `किताबें ${d} को बंद हो गईं।`, trouble: (n: number) => `${rs(n)} की कटौती नहीं हो पाई। खाते में पैसे रखिए, Razorpay फिर से कोशिश करेगा।`,
    pausedText: "कटौती आपके UPI ऐप में रुकी है। वहीं से फिर चालू कर सकते हैं।", cutOn: (n: number, d: string) => `अगली कटौती: ${rs(n)}, ${d}`, noCut: "अपने आप कुछ नहीं कटेगा", stop: "पास बंद करें",
    stopSure: (n: number, d: string) => `बंद करने पर आगे ${rs(n)} नहीं कटेंगे। किताबें ${d} तक पढ़ सकते हैं।`, stopYes: "हाँ, बंद करें", stopNo: "रहने दीजिए", stopped: "पास बंद हो गया। अब कुछ नहीं कटेगा।",
    stopping: "पास बंद कर दिया है। Razorpay से पुष्टि आते ही ईमेल भेजेंगे, आपको कुछ नहीं करना।", startAgain: "फिर से शुरू कीजिए", shelf: "मेरी अलमारी", freshStrip: "इस महीने नई", goOn: "आगे पढ़िए",
    pageNo: (n: number) => `पेज ${n}`, mine: "मेरी खरीदी हुई किताबें", mineSub: "ये हमेशा के लिए आपकी हैं।", tools: "Excel टूल और PDF किट", manage: "पास की जानकारी", signOut: "साइन आउट",
  },
  en: {
    other: "हिंदी", monthName: "Monthly pass", yearName: "1 year pass",
    st: { live: "Running", pending: "Charge failed", paused: "Paused in the UPI app", stopped: "Stopped", failed: "Payment failed", done: "Finished" } as Record<string, string>,
    openTill: (d: string) => `Your books are open until ${d}.`,
    closedOn: (d: string) => `Your books closed on ${d}.`, trouble: (n: number) => `The ${rs(n)} charge did not go through. Keep the money in your account; Razorpay will try again.`,
    pausedText: "The charge is paused in your UPI app. You can start it again there.", cutOn: (n: number, d: string) => `Next charge: ${rs(n)}, ${d}`, noCut: "Nothing is charged by itself", stop: "Stop the pass",
    stopSure: (n: number, d: string) => `No more ${rs(n)} charges after this. You can read until ${d}.`, stopYes: "Yes, stop it", stopNo: "Keep it", stopped: "The pass is stopped. Nothing more will be charged.",
    stopping: "The pass is stopped. We will email you when Razorpay confirms it; you need not do anything.", startAgain: "Start again", shelf: "My bookshelf", freshStrip: "New this month", goOn: "Continue reading",
    pageNo: (n: number) => `Page ${n}`, mine: "Books I bought", mineSub: "These are yours for good.", tools: "Excel tools and PDF kits", manage: "Pass details", signOut: "Sign out",
  },
} as const;
export type Words = (typeof W)[Lang];

type P = { first: number; monthly: number; back?: boolean };
/** The one line that tells of the automatic charge. It stands on the card of the monthly pass and where it is paid: small, never left out. */
export const monthLine = ({ first, monthly, back }: P) => (back ? `${rs(monthly)}/month. Cancel\u00a0anytime.` : `${rs(first)} first month, then ${rs(monthly)}/month. Cancel\u00a0anytime.`);
export const EN = {
  title: (n: number) => `All ${n} ebooks. One\u00a0pass.`, sub: "Read in Hindi or English.",
  year: "1 year", month: "Monthly", best: "Best value", once: "One-time fee for 1 year", firstMonth: "first month", offerEnds: (t: number) => `Offer ends ${day(t, "en")}, ${clockTime(t, "en")}`, left: ["days", "hours", "min", "sec"],
  getYear: "Get 1 year pass", getMonth: "Get monthly pass", inside: "What you get", seeAll: (n: number) => `See all ${n} ebooks`, single: (n: number) => `Or buy a single ebook from ${rs(n)}`,
  faq: [
    ["What is the difference?", "Both open every ebook. The 1 year pass also has the Excel tools and PDF kits to download."],
    ["Can I download the ebooks?", "No. You read them on this website, on a phone or a computer."],
    ["How do I cancel the monthly pass?", "Open Account and press “Stop the pass”. No more money is taken, and you can read until the end of the month you paid for."],
  ] as [string, string][],
  faqYear: [["What do I get?", "Every ebook for 1 year, and the Excel tools and PDF kits to download."], ["Can I download the ebooks?", "No. You read them on this website, on a phone or a computer."]] as [string, string][],
  hasYear: "You already have the 1 year pass.", running: (d: string) => `Your pass is active until ${d}.`, open: "Open my ebooks",
  form: { year: "1 year pass", month: "Monthly pass" }, back: "Back", name: "Name", mobile: "Mobile number", email: "Email",
  mailLine: "We’ll send your pass details by email.", waLine: "We’ll send your pass details by email and on WhatsApp.",
  meant: (e: string) => `Did you mean ${e}?`, fixIt: "Yes", today: "Today", from: (t: number) => `From ${day(t, "en")}`, perMonth: (n: number) => `${rs(n)}/month`, leftOver: (d: string) => `Your earlier pass is open until ${d}. The new month starts after it.`,
  pay: (n: number) => `Pay ${rs(n)}`, wait: "Please wait…", safe: "Secured by Razorpay. By paying you agree to our", terms: "terms",
  page: "Payment window not showing? Press here", closed: "Payment not completed. No money was taken.", comeBack: "After paying, come back to this page. Your ebooks open here.",
  err: { name: "Enter your name.", mobile: "Enter a 10-digit mobile number.", email: "Enter a correct email, like name@gmail.com", net: "No internet. Please try again.", pay: "The payment did not start. Please try again in a moment.", failed: "The payment did not go through. Please try again.", busy: "Too many tries. Please try again a little later.", off: "This pass is not on sale right now." },
  ended: (n: number) => `The offer has ended. The price is now ${rs(n)}.`, wasBack: (n: number) => `You have already used the first-month price. Today you pay ${rs(n)}.`, changed: (n: number) => `The price has changed. Today you pay ${rs(n)}.`,
  isRunning: "This email already has an active pass.", isYear: "This email already has the 1 year pass.", signIn: "Sign in",
  done: "Your pass is active", until: (d: string) => `Valid until ${d}`, next: (n: number, d: string) => `Next payment ${rs(n)} on ${d}`,
  sent: (e: string) => `We also sent a link to ${e}.`, oldAcc: (e: string) => `${e} already has an account. Open the link we sent there, or sign in.`,
  wrongMail: "Wrong email?", newMail: "Correct email", saveMail: "Change email", mailSaved: "Email changed. A new link is on its way.", mailTaken: "This email already has an account. Please write to us.", mailNo: "This email can no longer be changed here. Please write to us.",
  waiting: "Checking your payment…", waitingSub: "Please keep this page open.", notPaid: "We don’t see the payment yet.", notPaidSub: "If money was taken, your pass opens by itself in a few minutes.", retry: "Pay again", doubled: "You already had an active pass. This second payment will be refunded.",
} as const;
