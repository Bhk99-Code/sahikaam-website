import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";
import { run } from "@/lib/db";
import { stopMonthly } from "@/lib/pass";
import { cleanSettings, offerEnd, passSettings, savePassSettings } from "@/lib/passSettings";
import { day, clockTime } from "@/lib/passWords";

/** Owner-only: switch, prices, launch offer, and stopping one buyer's pass (form posts from /admin/passes). */
export async function POST(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 404 });
  const f = await req.formData(), act = String(f.get("action") ?? ""), s = passSettings(), n = (k: string) => Number(f.get(k));
  let ok = "", err = "";
  if (act === "prices") {
    const p = { first: n("first"), monthly: n("monthly"), year: n("year"), offer: f.get("offer") ? n("offer") : null };
    if (![p.first, p.monthly, p.year, ...(p.offer == null ? [] : [p.offer])].every((x) => Number.isInteger(x) && x >= 1)) err = "Prices must be whole rupees.";
    else if (p.monthly > 15000 || p.first > 15000) err = "Autopay by UPI works only up to ₹15,000.";
    else if (p.offer != null && p.offer >= p.year) err = "The offer must be lower than the yearly price.";
    else { savePassSettings(cleanSettings({ ...s, ...p })); ok = "Prices saved. People who already have a monthly pass keep their old price."; }
  } else if (act === "offer") {
    const days = n("days");
    if (!s.offer) err = "Set an offer price first.";
    else if (!Number.isInteger(days) || days < 1 || days > 60) err = "Choose 1 to 60 days.";
    else { const until = offerEnd(days); savePassSettings({ ...s, offerUntil: until }); ok = `The offer runs until ${day(until, "en")}, ${clockTime(until, "en")}. The price then goes back by itself.`; }
  } else if (act === "offer_off") { savePassSettings({ ...s, offerUntil: null }); ok = "Offer ended."; }
  else if (act === "on" || act === "off") { savePassSettings({ ...s, on: act === "on" }); ok = act === "on" ? "The passes are on sale." : "The passes are hidden. Running monthly passes go on."; }
  else if (act === "month_on" || act === "month_off") { savePassSettings({ ...s, month: act === "month_on" }); ok = act === "month_on" ? "The monthly pass is on sale beside the yearly one." : "The monthly pass is hidden. Running ones go on."; }
  else if (act === "wa_on" || act === "wa_off") { savePassSettings({ ...s, wa: act === "wa_on" }); ok = act === "wa_on" ? "The form now says that details come by email and on WhatsApp." : "The form now speaks of email only."; }
  else if (act === "stop") { const r = await stopMonthly(String(f.get("user_id") ?? ""), "admin"); if (r) ok = r.sure ? "Stopped. No more money is taken." : "Stopped here. Razorpay has not answered yet; it is tried again every 5 minutes."; else err = "No running pass."; }
  else if (act === "flag_done") { await run("UPDATE pass_subs SET flag = NULL WHERE id = ?", [String(f.get("id") ?? "")]); ok = "Marked as settled."; }
  else err = "Unknown action.";
  return new NextResponse(null, { status: 303, headers: { Location: `/admin/passes?${err ? "err" : "ok"}=${encodeURIComponent(err || ok)}` } });
}
