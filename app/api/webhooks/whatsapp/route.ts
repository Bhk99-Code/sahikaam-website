import { NextResponse } from "next/server";
import { normalizePhone } from "@/lib/auth";
import { gharReady } from "@/lib/ghar/server";
import { asked, chat, type In } from "@/lib/ghar/waChat";
import { answered, startClock } from "@/lib/ghar/waFollow";
import { allowed, chatOn, firstTime, forgetSeen, forward, isStop, signedByMeta, stopFor, verifyWord, waReady, waSend } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** Meta asks once, when this address is registered (sahikaam-kvm4 script wa-code does that). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === verifyWord() ? new NextResponse(q.get("hub.challenge") ?? "") : NextResponse.json({ error: "no" }, { status: 403 });
}

/** One person's messages one after the other, also when they come in two notices at once. */
const line: Map<string, Promise<unknown>> = ((globalThis as any).__waLine ??= new Map());
function inTurn(who: string, job: () => Promise<void>) {
  const p = (line.get(who) ?? Promise.resolve()).catch(() => {}).then(job);
  line.set(who, p); void p.catch(() => {}).finally(() => { if (line.get(who) === p) line.delete(who); });
  return p;
}

function read(m: any, name?: string): In {
  if (m.type === "text") return { text: String(m.text?.body ?? "").slice(0, 2000), name };
  if (m.type === "interactive") return { id: String(m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? ""), name };
  if (m.type === "button") return { id: String(m.button?.payload ?? ""), text: String(m.button?.text ?? ""), name };
  if (m.type === "location") return { loc: { lat: Number(m.location?.latitude), lon: Number(m.location?.longitude) }, name };
  return { other: true, name };
}

async function message(m: any, contact: any) {
  const mobile = m.from ? normalizePhone(m.from) : null, who = mobile ?? (m.from ? "+" + String(m.from).replace(/\D/g, "") : String(m.from_user_id ?? contact?.user_id ?? ""));
  if (!who || !m.id || m.type === "reaction" || m.type === "system" || m.type === "unsupported" || !allowed(who)) return;
  if (!(await firstTime(m.id))) return;
  const i = read(m, String(contact?.profile?.name ?? "").slice(0, 60));
  try {
    // Stopping works whatever else is switched on or off, and at any age of the notice.
    if (i.id === "stop" || (!i.id && i.text && isStop(i.text, await asked(who)))) {
      await stopFor(who);
      await waSend(who, { text: 'ठीक है, अब हम आपको अपनी तरफ़ से कोई संदेश नहीं भेजेंगे।\n\nकभी घर का बजट देखना हो तो यहाँ "बजट" लिखिए।' });
      return;
    }
    if (mobile) await answered(mobile);
    if (!chatOn() || !gharReady() || Date.now() - Number(m.timestamp) * 1000 > 23 * 3_600_000) return; // after 24 hours an answer is not allowed any more
    await chat(who, mobile, i);
  } catch (e: any) { await forgetSeen(m.id).catch(() => {}); throw e; }
}

export async function POST(req: Request) {
  const raw = await req.text(), sig = req.headers.get("x-hub-signature-256");
  if (!waReady() || !signedByMeta(raw, sig)) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  startClock(); forward(raw, sig);
  let body: any; try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  const jobs: Promise<void>[] = [];
  for (const c of (body.entry ?? []).flatMap((e: any) => e.changes ?? [])) {
    const v = c.value ?? {};
    if (v.metadata?.phone_number_id && v.metadata.phone_number_id !== process.env.WHATSAPP_PHONE_ID) continue; // another number of the same account
    for (const m of v.messages ?? []) {
      const contact = (v.contacts ?? []).find((x: any) => x.wa_id === m.from || x.user_id === m.from_user_id) ?? v.contacts?.[0];
      jobs.push(inTurn(String(m.from ?? m.from_user_id ?? ""), () => message(m, contact)));
    }
    // "Stop offers" chosen in WhatsApp's own menu.
    for (const p of v.user_preferences ?? []) if (p.value === "stop") { const w = p.wa_id && normalizePhone(p.wa_id); if (w) jobs.push(stopFor(w)); }
    for (const s of v.statuses ?? []) if (s.status === "failed") console.error("whatsapp not delivered: code", Number(s.errors?.[0]?.code) || 0);
  }
  const bad = (await Promise.allSettled(jobs)).filter((r) => r.status === "rejected");
  // Not handled (the database was away): Meta brings it again.
  if (bad.length) { console.error("whatsapp notice", bad.map((r: any) => r.reason?.message).join("; ")); return NextResponse.json({ error: "again" }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
