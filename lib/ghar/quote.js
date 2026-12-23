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
  return {ok: true, low: q.est.low, high: q.est.high, total: q.est.all, area: q.est.area, floors: q.est.floors, beds: x.beds, changed, noWall: !!(a.wall && q.full), picked: [...(x.tower ? ['tower'] : []), ...q.est.extras.map(e => e.key)], q, more: () => extrasFor(B, x, q)};
}
/* for the bought report: usual work the customer did not pick, priced for this house, and what the stair tower on the roof adds (or added) */
function extrasFor(B, x, q){
  const e = quote(B, {...x, wall: 0, extras: ['water', 'front', 'papers'].filter(k => !x.extras.includes(k))}).est, on = quote(B, {...x, tower: true}).est, off = quote(B, {...x, tower: false}).est;
  return {list: e.extras, hasTower: x.tower, tower: on.area - off.area, towerSum: on.total - off.total};
}
/* the savings slab for a total */
const slabOf = (S, total) => S.slabs.findIndex(s => total >= s.from && (s.to === null || total < s.to));
/* what the browser may see: only the lower end before the number, never the parts or rates */
function publicView(Q, S, full){
  if (!Q.ok) return {ok: false};
  const e = Q.q.est, v = {ok: true, low: Q.low, crore: Q.high >= 1e7, floors: Q.floors};
  return full ? {...v, high: Q.high, area: Q.area, beds: Q.beds, psf: e.perSqft, picked: Q.picked, extra: e.extraSum, house: [e.total * e.low / e.all, e.total * e.high / e.all], slab: slabOf(S, Q.total), changed: Q.changed, noWall: Q.noWall} : v;
}
/* the form's lists, with city names only */
const formData = (B, S) => ({rooms: {master: {options: B.rooms.master.options}, bed: {options: B.rooms.bed.options}}, cities: {states: Object.fromEntries(Object.entries(B.cities.states).map(([k, l]) => [k, l.map(c => [c[0]])]))}, slabs: S.slabs.map(({from, to, save}) => ({from, to, save}))});
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./engine.js')); module.exports = {quoteFor, slabOf, publicView, formData}; }
