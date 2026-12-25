/* The only file that turns the page's answers into the calculator's questions.
   a = {city, w, l, floors (0 = engine decides), beds, cars, balconies, extra, size 0-3, wall 0-4, extras: [keys of B.extras, and 'tower' for the stair tower on the roof]}
   -> {ok, low, high, total, area, floors, beds, changed, q (the engine's full answer)} or {ok:false}
   Not asked on this page, so set here: open space 10% (20% above 1,350 sqft) and a compact hall and kitchen up to 1,000 sqft. */
function quoteFor(B, a){
  const pick = a.extras || [], plot = a.w * a.l, o = B.rooms;
  let x = {w: a.w, l: a.l, city: a.city, open: plot <= 1350 ? .1 : .2, tight: plot <= 1000, beds: a.beds, extra: a.extra, cars: a.cars, balconies: a.floors === 1 ? 0 : a.balconies,
    master: o.master.options[a.size], bed: o.bed.options[a.size], floors: a.floors, wall: a.wall, extras: pick.filter(k => k !== 'tower'), tower: pick.includes('tower')};
  let q = quote(B, x), changed = null;
  if (!q.ok) { const c = q.fixes[0]; if (!c) return {ok: false}; x = {...x, ...c}; q = quote(B, x); if (!q.ok) return {ok: false}; changed = {...c}; if (c.floors === 0) changed.floors = q.plan.floors; }
  wireBySize(q.est); tileSum(q.est);
  return {ok: true, low: q.est.low, high: q.est.high, total: q.est.all, area: q.est.area, floors: q.est.floors, beds: x.beds, changed, noWall: !!(a.wall && q.full), picked: [...(x.tower ? ['tower'] : []), ...q.est.extras.map(e => e.key)], q, more: () => extrasFor(B, x, q)};
}
/* The rule book counts the wire in one sum. By size: half 1 mm, a third 2.5 mm, the rest 4 mm, in whole bundles that add up to that sum.
   The bought report and the four open counts on the free page both read it from here. */
const WIRE = [['1 mm, लाइट और पंखे', 1 / 2], ['2.5 mm, सॉकेट', 1 / 3], ['4 mm, AC, गीज़र और मेन लाइन', 1 / 6]];
function wireBySize(est){
  const p = est.parts.find(p => p.rows.some(r => r.key === 'wire')), n = p.rows.find(r => r.key === 'wire').qty, x = WIRE.map(([, s]) => s * n + 1e-9), k = x.map(Math.floor);
  x.map((v, i) => [v - k[i], i]).sort((a, b) => b[0] - a[0]).slice(0, n - k.reduce((a, b) => a + b, 0)).forEach(([, i]) => k[i]++);
  p.details = [{title: 'तार, साइज़ के हिसाब से', cols: ['तार', 'बंडल'], units: [''], sum: [n], rows: WIRE.map(([w], i) => [w, k[i]])}, ...p.details];
}
/* Kitchen wall tiles stand in the kitchen's own part, so the tile part says where the rest of the whole house's sum is. */
function tileSum(est){
  const p = est.parts.find(p => p.rows.some(r => r.key === 'floorTile')), sum = (rows) => rows.filter(r => TILE.includes(r.name)).reduce((s, r) => s + r.qty, 0), here = Math.round(sum(p.rows)), all = Math.round(sum(est.parts.flatMap(x => x.rows)));
  if (all > here) p.details = [...p.details, {title: 'पूरे घर की टाइल का जोड़', cols: ['कहाँ', 'sqft'], units: [''], sum: [all], rows: [['फ़र्श, पार्किंग, स्कर्टिंग और बाथरूम', here], ['किचन की दीवार, किचन वाले हिस्से में', all - here]]}];
}
/* The four counts that are open on the free page: cement and steel of the structure, wire by size, tiles for floors, bathrooms and kitchen. And how many lines the report holds.
   No other count, no rate and no sum leaves the server, and not where the cement and steel go. */
const TILE = ['फ़र्श की टाइल', 'पार्किंग की टाइल', 'स्कर्टिंग की टाइल', 'बाथरूम की दीवार की टाइल', 'दीवार की टाइल, 10% कटिंग समेत'];
function counts(est){
  const rows = est.parts.flatMap(p => p.rows);
  return {cement: est.row.cement.qty, steel: est.row.steel.qty, wire: est.parts.flatMap(p => p.details).find(d => d.title.startsWith('तार')).rows.map(r => r[1]), tile: Math.round(rows.filter(r => TILE.includes(r.name)).reduce((s, r) => s + r.qty, 0)), lines: rows.length};
}
/* for the bought report: usual work the customer did not pick, priced for this house, and what the stair tower on the roof adds (or added) */
function extrasFor(B, x, q){
  const e = quote(B, {...x, wall: 0, extras: ['water', 'front', 'papers'].filter(k => !x.extras.includes(k))}).est, on = quote(B, {...x, tower: true}).est, off = quote(B, {...x, tower: false}).est;
  return {list: e.extras, hasTower: x.tower, tower: on.area - off.area, towerSum: on.total - off.total};
}
/* the savings slab for a total */
const slabOf = (S, total) => S.slabs.findIndex(s => total >= s.from && (s.to === null || total < s.to));
/* what the browser may see: no figure before the number, then the range and four counts, never the exact total, the other parts or the rates */
function publicView(Q, S, full){
  if (!Q.ok) return {ok: false};
  const e = Q.q.est, v = {ok: true, floors: Q.floors};
  return full ? {...v, low: Q.low, high: Q.high, crore: Q.high >= 1e7, area: Q.area, beds: Q.beds, picked: Q.picked, slab: slabOf(S, Q.total), changed: Q.changed, noWall: Q.noWall, counts: counts(e)} : v;
}
/* the form's lists, with city names only */
const formData = (B, S) => ({rooms: {master: {options: B.rooms.master.options}, bed: {options: B.rooms.bed.options}}, cities: {states: Object.fromEntries(Object.entries(B.cities.states).map(([k, l]) => [k, l.map(c => [c[0]])]))}, slabs: S.slabs.map(({from, to, save}) => ({from, to, save}))});
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./engine.js')); module.exports = {quoteFor, slabOf, publicView, formData}; }
