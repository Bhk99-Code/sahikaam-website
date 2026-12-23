/* SahiKaam house engine. It holds no size, thumb rule or rate of its own: everything comes from rulebook.json (B).
   planHouse: adds up the rooms the customer asked for, puts them on the plot, decides the floors.
   estimate:  turns the built-up area into measures, and measures x rate into 12 parts, site cost and a total.
   quote:     both in one call, for the form and for other pages. See ../README.md. */
'use strict';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ft = d => d[0] * d[1];
const areaOf = r => r.size[0] * r.size[1] * r.n;
/* half of every wall around a room belongs to it: 12 x 14 with 8 inch walls takes 12.67 x 14.67 */
const wallsOf = (r, t) => ((r.size[0] + t) * (r.size[1] + t) - r.size[0] * r.size[1]) * r.n;
/* rooms asked for -> [{k, name, size, n}]; the plot plays no part here */
function rooms(B, q, floors){
  const R = B.rooms, L = (q.tight ? B.tight : B.living)[q.beds], up = floors > 1, list = [];
  const add = (k, name, size, n) => { if (n) list.push({k, name, size, n}); };
  add('master', R.master.name, q.master, 1);
  add('masterBath', R.masterBath.name, R.masterBath.v, 1);
  add('bed', R.bed.name, q.bed, q.beds - 1);
  add('bedBath', R.bedBath.name, R.bedBath.v, q.beds - 1);
  add('extraBath', R.extraBath.name, R.extraBath.v, q.extra);
  for (const k of Object.keys(L)) if (k !== 'lounge' || up) add(k, B.livingNames[k], L[k], 1);
  add('stair', R.stair.name, q.tight ? B.tight.stair : R.stair.v, up ? floors : 0);
  return list;
}
/* q: {plot, open, beds, master:[w,l], bed:[w,l], cars, balconies, extra, tight} on this many floors */
function planOn(B, q, floors){
  const R = B.rooms, X = B.loss, t = X.wall.v / 12, up = floors - 1, list = rooms(B, q, floors);
  const leftOf = r => X.left.of.includes(r.k) ? areaOf(r) * X.left.v : 0;
  const cars = q.cars === 1 ? ft(R.car.v) : Math.floor(q.cars / 2) * ft(R.car2.v) + (q.cars % 2) * ft(R.car.v), balcony = q.balconies * ft(R.balcony.v);
  const passage = q.beds === 1 && !up ? ft(X.passage.one) : floors * ft(X.passage.v) + Math.max(0, q.beds - 2 * floors) * ft(X.passage.more);
  const net = list.reduce((s, r) => s + areaOf(r), 0), left = list.reduce((s, r) => s + leftOf(r), 0);
  const outer = floors * 4.2 * Math.sqrt((net + passage) / floors) * t / 2;   // outside walls belong to the house alone
  const walls = list.reduce((s, r) => s + wallsOf(r, t), 0) + outer;
  const total = Math.round((net + passage + walls + left + cars + balcony) / 10) * 10;
  const out = {floors, list, outer: floors * 4.2 * Math.sqrt((net + passage) / floors), net, passage, walls, left, cars, balcony, total, loss: (passage + walls + left) / net, limit: q.plot * (1 - q.open) * B.fit.squeeze.v, ok: false, beds: null};
  if (up > q.beds) return {...out, why: 'many'};
  /* one room with its walls and leftover, by key */
  const g = k => { const r = list.find(r => r.k === k); return r ? (areaOf(r) + wallsOf(r, t) + leftOf(r)) / r.n : 0; };
  const each = (passage + outer) / floors, living = ['hall', 'kitchen', 'wash', 'pooja', 'dining', 'store'].reduce((s, k) => s + g(k), 0);
  const small = g('bed') + g('bedBath'), big = g('master') + g('masterBath'), bath = g('extraBath'), stair = g('stair');
  if (!up) return total <= out.limit ? {...out, ok: true, beds: [q.beds], each: [total]} : {...out, why: 'few'};
  /* hall, kitchen, parking, stair and one extra toilet below; master upstairs; balconies overhang */
  const gBath = Math.min(1, q.extra), base = living + cars + stair + gBath * bath + each, want = Math.floor(q.beds / floors);
  const tries = [...Array(q.beds)].map((_, k) => k).filter(k => q.beds - k >= up).sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b);
  for (const k of tries) {
    const rest = q.beds - k, beds = [k], area = [base + k * small];
    for (let i = 0; i < up; i++) {
      const n = Math.floor(rest / up) + (i < rest % up ? 1 : 0), b = Math.floor((q.extra - gBath) / up) + (i < (q.extra - gBath) % up ? 1 : 0);
      beds.push(n); area.push(each + stair + b * bath + (i ? n * small : big + (n - 1) * small + g('lounge')));
    }
    if (area.every(a => a <= out.limit)) return {...out, ok: true, beds, each: area.map(Math.round)};
  }
  return {...out, why: base > out.limit ? 'base' : 'few'};
}
/* q.floors: 0 = the engine decides (fewest that fit; balconies need an upper floor) */
function planHouse(B, q){
  if (q.floors) return planOn(B, q, q.floors);
  let last;
  for (let f = q.balconies ? 2 : 1; f <= B.fit.maxFloors.v; f++) { const p = planOn(B, q, f); if (p.ok) return p; if (p.why !== 'many' || !last) last = p; }
  return last;
}
/* smaller changes that would fit, one change at a time first */
function whatFits(B, q){
  const ok = p => planHouse(B, {...q, ...p}).ok, out = [], M = B.rooms.master.options[0], S = B.rooms.bed.options[0];
  const smaller = ft(q.master) > ft(M) || ft(q.bed) > ft(S) ? {master: M, bed: S} : null;
  if (q.floors && ok({floors: 0})) out.push({floors: planHouse(B, {...q, floors: 0}).floors});
  for (let n = q.cars - 1; n >= 0; n--) if (ok({cars: n})) { out.push({cars: n}); break; }
  if (!q.tight && ok({tight: true})) out.push({tight: true});
  if (smaller && ok(smaller)) out.push(smaller);
  for (const o of [...B.fit.open.options].reverse()) if (o < q.open && ok({open: o})) { out.push({open: o}); break; }
  if (!out.length) {                             // no single change is enough
    const open = Math.min(q.open, B.fit.open.options[0]), tight = true;
    const c = [{tight, open}, {tight, cars: 0}, {tight, open, cars: 0}, {tight, open, ...smaller}, {tight, open, cars: 0, ...smaller}, {tight, open, cars: 0, floors: 0, ...smaller}].find(ok);
    if (c) out.push(c);
  }
  for (let n = q.beds - 1; n >= 1; n--) if (ok({beds: n})) { out.push({beds: n}); break; }
  return out.slice(0, 4);
}

/* tier 3 rate -> this tier's rate, rounded the way a contractor would say it */
const tierRate = (B, tier, r) => {
  if (tier === 3) return r;
  const v = r * B.tiers.rates[tier] / B.tiers.rates[3], step = v >= 1000 ? 50 : v >= 100 ? 5 : v >= 20 ? 1 : .5;
  return Math.round(v / step) * step;
};
const tierOf = (B, city) => { for (const l of Object.values(B.cities.states)) for (const c of l) if (c[0] === city) return c[1]; return 3; };
const ROUND = {round: Math.round, ceil: v => Math.ceil(v - 1e-9), ten: v => Math.round(v / 10) * 10, hundred: v => Math.round(v / 100) * 100, tenth: v => Math.round(v * 10) / 10};
const money = v => Math.round(v * 100) / 100, add = a => a.reduce((x, y) => x + y, 0), inr = v => Math.round(v).toLocaleString('en-IN');
/* split a whole number in the given shares, the last share takes what rounding leaves */
const share = (total, parts) => { const s = add(parts), o = parts.map(p => Math.round(total * p / s)), last = parts.reduce((m, p, i) => p ? i : m, 0); o[last] += total - add(o); return o; };

/* every measure a rate is multiplied with. h: see estimate */
function measures(B, h){
  const K = B.count, {floors, beds, baths, plan} = h, tower = h.tower ? K.tower.v : 0, base = h.area, area = base + tower;
  const roof = base / floors, ground = plan && !h.ownArea && floors > 1 && plan.each ? plan.each[0] : roof;
  const n = k => plan ? plan.list.filter(r => r.k === k).reduce((s, r) => s + r.n, 0) : 1, scale = plan ? base / plan.total : 1;
  /* walls: every room has half of each wall around it, the outside wall belongs to the house alone */
  const per = r => 2 * (r.size[0] + r.size[1]) * r.n, isBath = r => /Bath$/.test(r.k), W = K.brick;
  let psf = 0, counted = false;
  if (plan) {
    const outer = plan.outer, inner = Math.max(0, add(plan.list.map(per)) / 2 - outer / 2);
    psf = (outer * W.nine + inner * W.half) * W.high * W.waste / plan.total; counted = psf >= W.min && psf <= W.max;
  }
  const flat = K.brickFlat.steps.find(s => s[0] === null || base <= s[0])[1], brickRate = counted ? psf : flat;
  const floorAll = plan ? (plan.total - plan.walls - add(plan.list.filter(r => r.k === 'stair').map(areaOf))) * scale : base * K.floorTile.v;
  const park = plan ? plan.cars * scale : 0, skirting = base * K.skirting.v;
  const bathTile = plan ? add(plan.list.filter(isBath).map(r => per(r) * K.bathTile.high - K.bathTile.door * r.n)) : baths * K.bathTile.v;
  const w = h.w || 1, l = h.l || 1, side = roof * w / l, round = 2 * (Math.sqrt(side) + Math.sqrt(roof / (w / l)));
  const paintOut = round * K.paintOut.v * floors + (tower ? 4 * Math.sqrt(tower) * K.paintOut.v : 0), paintIn = area * K.paintIn.v;
  const L = K.lights, lights = [['हॉल', L.hall], [`${beds} बेडरूम, हर एक में ${L.bed}`, beds * L.bed], [`${baths} बाथरूम, हर एक में ${L.bath}`, baths * L.bath], ['बाहर का सामना', L.front], ['किचन', L.kitchen],
    ['पार्किंग', !plan || plan.cars ? L.parking : 0], ['सीढ़ी', L.stair * floors], ['स्टोर', n('store') * L.store], ['पूजा', n('pooja') * L.pooja], ['छत का दरवाज़ा', L.roof]].filter(r => r[1]);
  const T = K.tower.v;
  return {house: 1, area, base, tower, roof, ground, baths, floors, plinth: floors === 1 ? ground : 0, bricks: area * brickRate, brickRate, brickCounted: psf, fill: ground * K.fill.v,
    floorTile: Math.max(0, floorAll - park), parkTile: park, skirting, floorAll: floorAll + skirting, bathTile, bedFloor: floorAll, groutArea: floorAll + skirting + bathTile,
    steps: floors * K.steps.v, stairRail: floors * K.stairRail.v, balconyRail: (h.balconies || 0) * K.balconyRail.v,
    conduit: area * K.conduit.v, wire: area * K.wire.v, boards: area * K.boards.v, fans: Math.max(K.fans.v, beds + 3 + 2 * (floors - 1)), lights: add(lights.map(r => r[1])), lightList: lights, exhaust: baths + 1,
    paintIn, paintOut, putty: Math.ceil((paintIn + area * K.ceiling.v) / K.putty.v), paintLitre: Math.round(area * K.paintLitre.v),
    windows: Math.max(3, Math.round(area * K.windows.v)), doors: beds + K.moreDoors.v,
    wet: roof + 40 * baths, acs: beds + 1, inverter: 1, ceilingRooms: plan ? add(plan.list.filter(r => ['hall', 'master', 'bed'].includes(r.k)).map(areaOf)) : base * B.ceilingRooms.v};
}
/* the inside of a part: same shape as "details" in the report's data.json, every table adds up */
function details(B, d, M, rows, tier){
  const row = k => rows.find(r => r.key === k);
  if (d.split) {
    const q = d.split.map(k => row(k).qty), col = q.map((t, i) => share(t, d.rows.map(r => r[i + 1])));
    return {title: d.title, cols: d.cols, units: d.units, sum: q, rows: d.rows.map((r, j) => [r[0], ...col.map(c => c[j])])};
  }
  if (d.labour) { const L = row(d.labour), rate = share(L.rate, d.rows.map(r => r[3])); return {title: d.title, total: L.amt, rows: d.rows.map((r, j) => [r[0], L.qty, 'sqft', rate[j]])}; }
  if (d.make === 'lights') return {title: d.title, cols: ['जगह', 'लाइट'], units: [''], sum: [M.lights], rows: M.lightList};
  if (d.make === 'tiles') {
    const t = ROUND.tenth, list = [['फ़र्श, दीवारें छोड़कर', M.floorTile, row('floorTile')], ['पार्किंग', M.parkTile, row('parkTile')], ['स्कर्टिंग, 4 इंच ऊँची', M.skirting, row('skirting')], [`${M.baths} बाथरूम की दीवार, 11 फुट तक`, M.bathTile, row('bathTile')]].filter(r => r[2]).map(r => [r[0], t(r[1]), r[2].qty]);
    return {title: d.title, cols: ['जगह', 'असली माप', '10% कटिंग जोड़कर'], units: ['sqft', 'sqft'], sum: [1, 2].map(i => t(add(list.map(r => r[i])))), rows: list};
  }
  if (d.make === 'bath') { const o = d.rows.map(r => /मज़दूरी/.test(r[0]) ? [r[0], r[1], r[2], tierRate(B, tier, r[3])] : r); return {title: d.title, total: add(o.map(r => r[1] * r[3])), rows: o}; }
  return d;
}
/* extra work the customer picked; never inside the main total */
function extrasOf(B, h, M){
  const pick = h.extras || [], out = B.extras.filter(e => pick.includes(e.key)).map(e => {
    const rows = e.rows.map(r => { const qty = Math.round(M[r.basis] * r.per), rate = r.basis === 'inverter' ? B.inverter.v[Math.min(h.floors, B.inverter.v.length) - 1] : r.rate; return {name: r.name, qty, unit: r.unit, rate, amt: qty * rate}; });
    return {key: e.key, name: e.name, note: e.note, rows, sum: add(rows.map(r => r.amt))};
  });
  const G = B.boundary, sides = (G.options[h.wall || 0] || [0, []])[1];
  if (sides.length && h.w && h.l) {
    const S = {front: ['सामने की डिज़ाइनर दीवार', h.w - G.gate, G.front], side: ['साइड की दीवार', h.l, G.other], back: ['पीछे की दीवार', h.w, G.other], side2: ['दूसरी साइड की दीवार', h.l, G.other]};
    const rows = sides.map(k => S[k]).filter(s => s[1] > 0).map(([name, qty, rate]) => ({name, qty, unit: 'फुट', rate, amt: money(qty * rate)}));
    out.push({key: 'wall', name: 'बाउंड्री वॉल', note: `सामने से ${G.gate} फुट का गेट घटाया है। गेट का दाम घर के खर्च में है।`, rows, sum: add(rows.map(r => r.amt))});
  }
  return out;
}
/* h: {area, floors, beds, baths, tier or city, and when known: plan (from planHouse), ownArea, w, l, balconies, tower, extras: [keys], wall: 0..4} */
function estimate(B, h){
  const tier = h.tier || tierOf(B, h.city), M = measures(B, h);
  const parts = B.parts.map(p => {
    const rows = p.items.map(i => {
      const qty = ROUND[i.round](M[i.basis] * i.per), rate = i.rate === 'tier' ? B.tiers.rates[tier] : i.kind === 'l' ? tierRate(B, tier, i.rate) : i.rate;
      return {key: i.key, kind: i.kind, name: i.name.replace('{windows}', M.windows), qty, unit: i.unit, rate, one: i.one, amt: money(qty * rate)};
    }).filter(r => r.qty > 0);
    const words = {area: inr(M.area), baths: h.baths, putty: M.putty, paint: M.paintLitre, doors: M.doors, beds: h.beds, bathCost: inr(add(rows.map(r => r.amt)) / h.baths)};
    const say = t => t && t.replace(/\{(\w+)\}/g, (_, k) => words[k]);
    return {name: p.name, about: say(p.about), note: say(p.note), rows, details: (p.details || []).map(d => details(B, d, M, rows, tier)), sum: money(add(rows.map(r => r.amt)))};
  });
  const sub = money(add(parts.map(p => p.sum))), site = Math.round(sub * B.site.v / 100), total = Math.round(sub + site), kinds = {m: 0, l: 0, b: 0, o: site};
  parts.forEach(p => p.rows.forEach(r => { kinds[r.kind] += r.amt; }));
  const extras = extrasOf(B, h, M), extraSum = Math.round(add(extras.map(e => e.sum))), T = B.months, all = total + extraSum;
  return {tier, area: M.area, floors: h.floors, baths: h.baths, measures: M, parts, site: {...B.siteText, percent: B.site.v, base: sub, sum: site}, kinds, total, perSqft: total / M.area,
    extras, extraSum, all, low: all * B.range.low, high: all * B.range.high, row: Object.fromEntries(parts.flatMap(p => p.rows).map(r => [r.key, r])), months: Math.round(T.base + M.area / T.perArea + (h.floors - 1) * T.perFloor)};
}
/* The one call another page needs. a: the customer's answers
   {w, l, open, city, beds, master:[w,l], bed:[w,l], cars, balconies, extra, floors (0 = engine decides), tight, area (0 = engine decides), tower, extras, wall}
   -> {ok, why, plan, fixes, area, est}. est is null when the house does not fit. */
function quote(B, a){
  const q = {plot: a.w * a.l, open: a.open, beds: a.beds, master: a.master, bed: a.bed, cars: a.cars, balconies: a.balconies, extra: a.extra, floors: a.floors || 0, tight: !!a.tight};
  if (!(a.w >= 10 && a.l >= 10 && a.w <= 200 && a.l <= 200 && q.plot >= 200)) return {ok: false, why: 'plot', plan: null, fixes: [], area: 0, est: null};
  const plan = planHouse(B, q), own = +a.area > 0, area = own ? +a.area : plan.total;
  const why = own ? (area < 200 ? 'small' : area > q.plot * plan.floors * 1.1 ? 'big' : '') : plan.ok ? '' : plan.why;
  if (why) return {ok: false, why, plan, fixes: own ? [] : whatFits(B, q), area, est: null};
  const full = (own ? area / plan.floors : plan.each[0]) >= q.plot * B.boundary.full;
  return {ok: true, why: '', plan, fixes: [], area, full, est: estimate(B, {area, ownArea: own, floors: plan.floors, beds: a.beds, baths: a.beds + a.extra, city: a.city, plan, w: a.w, l: a.l, balconies: a.balconies, tower: a.tower, extras: a.extras, wall: full ? 0 : a.wall})};
}
if (typeof module !== 'undefined') module.exports = {planHouse, planOn, whatFits, estimate, quote, tierOf, tierRate, ft};
