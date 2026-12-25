// Is Razorpay's Subscriptions open for this account? node subs.js            reads only
// "make": the monthly plan and one unpaid subscription, as lib/pass.ts makes them, to look at the payment page. "end <id>": ends that one. No key is printed.
const [mode, id] = (process.env.SUBS || "look").split(" ");
const auth = "Basic " + Buffer.from(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET).toString("base64");
const call = async (m, at, body) => { const r = await fetch("https://api.razorpay.com/v1" + at, {method: m, headers: {Authorization: auth, ...(body ? {"Content-Type": "application/json"} : {})}, body: body && JSON.stringify(body)}); const j = await r.json().catch(() => ({})); return {http: r.status, j, err: j.error && String(j.error.description || "").slice(0, 200)}; };
const say = (t, r, x = "") => console.log(t, r.http, r.err || "ok", x);
(async () => {
  console.log("live key:", String(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID).startsWith("rzp_live"));
  if (mode === "look") {
    const p = await call("GET", "/plans?count=5"), s = await call("GET", "/subscriptions?count=5"), m = await call("GET", "/methods");
    say("plans", p, "count " + (p.j.items || []).length); say("subscriptions", s, "count " + (s.j.items || []).length);
    say("methods", m, JSON.stringify({upi: m.j.upi, upi_type: m.j.upi_type, card: m.j.card, recurring: m.j.recurring ? Object.fromEntries(Object.entries(m.j.recurring).map(([k, v]) => [k, typeof v === "object" ? Object.keys(v).length : v])) : null}));
  } else if (mode === "make") {
    const old = (await call("GET", "/plans?count=50")).j.items || [], have = old.find(p => p.period === "monthly" && p.item && p.item.amount === 119900 && p.item.name === "SahiKaam monthly pass");
    const p = have ? {http: 200, j: have} : await call("POST", "/plans", {period: "monthly", interval: 1, item: {name: "SahiKaam monthly pass", amount: 119900, currency: "INR"}}); say("plan", p, p.j.id);
    if (!p.j.id) return;
    const now = Math.floor(Date.now() / 1000), s = await call("POST", "/subscriptions", {plan_id: p.j.id, total_count: 120, quantity: 1, start_at: now + 30 * 86400, expire_by: now + 86400, customer_notify: false, addons: [{item: {name: "Monthly pass, first month", amount: 49900, currency: "INR"}}], notes: {product: "test-look"}});
    say("subscription", s, [s.j.id, s.j.status, s.j.short_url].join(" "));
  } else if (mode === "end") { const r = await call("POST", "/subscriptions/" + id + "/cancel", {cancel_at_cycle_end: false}); say("ended", r, r.j.status); }
})().catch(e => console.log("STOPPED", e.message));
