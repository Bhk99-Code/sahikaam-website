{
const $ = i => document.getElementById(i), each = (s, f) => document.querySelectorAll(s).forEach(f);
const nf = n => Math.round(n).toLocaleString('en-IN'), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/* window.GHAR = {key} on the real site: answers go to the server. Without it this is the sample, worked out in the browser. */
const LIVE = window.GHAR;
let L = 'hi', B, SAVE, book, REN, RCSS, Q = null, full = null, order = null, view = 'form', step = 1;
/* which report is being bought: the full one, or the short one with the structure's materials only. The long page has no such choice. */
let kind = 'full'; const NAMES = {full: 'ghar-kharch-report', short: 'ghar-dhancha-report'}, kindOf = short => short ? 'short' : 'full';
let A = {city: '', w: 0, l: 0, floors: 2, beds: 3, cars: 1, balconies: 1, extra: 1, size: 1, wall: 1, extras: []};
const t = w => w[L === 'hi' ? 0 : 1], lakhWord = () => L === 'hi' ? 'लाख' : 'lakh', crWord = () => L === 'hi' ? 'करोड़' : 'crore';
/* money as people say it: half lakhs, or crore with two places */
const half = v => String(Math.round(v / 5e4) / 2), cr = v => String(+(v / 1e7).toFixed(2));
const span = (a, b, big = b >= 1e7) => big ? [cr(a), cr(b), crWord()] : [half(a), half(b), lakhWord()];

function seg(k, list){
  $('g-' + k).innerHTML = list.map(([v, a, b]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}"${A[k] === v ? ' checked' : ''}><span>${a}${b ? `<em>${b}</em>` : ''}</span></label>`).join('');
}
/* City: type to search (Hindi or English), or the nearest listed city by location. A.city only ever holds a listed name. */
const cityName = () => cityLabel(A.city, L);
let note = null, hits = [], at = -1;   // note = [text, ...its words]; a city in it is kept by name so it follows the language
const say = (...n) => { note = n[0] ? n : null; const [w, ...c] = note || [T.c_priv]; $('citynote').textContent = t(typeof w === 'function' ? w(...c.map(x => cityLabel(x, L, 1))) : w); };
const stateName = s => L === 'hi' ? s : STATES[s] || s, full1 = c => { const n = cityLabel(c.name, L, 1), s = stateName(c.state); return n === s ? n : `${n}, ${s}`; };
function cityBox(){ const c = CITY.find(c => c.name === A.city); $('city').value = c ? full1(c) : ''; $('city').placeholder = t(T.typecity); say(...(note || [])); shut(); }
const shut = () => { $('citylist').hidden = true; $('citylist').innerHTML = ''; at = -1; $('city').setAttribute('aria-expanded', 'false'); $('city').removeAttribute('aria-activedescendant'); };
function suggest(){
  const v = A.city ? '' : $('city').value.trim(), top = POPULAR.map(p => p[0]);
  hits = v ? findCity(v, STATES, top) : top.map(n => ({city: CITY.find(c => c.name === n)})); at = -1;
  $('citylist').innerHTML = (v ? '' : `<li class="h" role="presentation">${t(T.popular)}</li>`) + (hits.map((h, i) => { const c = h.city, n = cityLabel(c.name, L, 1), s = stateName(c.state);
    return `<li role="option" id="c-${i}" data-i="${i}" aria-selected="false"><b>${esc(h.town || n)}</b><span>${esc(h.town ? t(T.c_by(n)) : n === s ? '' : s)}</span></li>`; }).join('') || `<li class="h" role="presentation">${t(T.c_none)}</li>`);
  $('citylist').hidden = false; $('citylist').scrollTop = 0; $('city').setAttribute('aria-expanded', 'true');
}
function choose(h){ A.city = h.city.name; if (h.town) say(T.c_near, h.town, A.city); else say(); cityBox(); fail('err'); keep(); }
/* a full name typed without tapping the list counts, if only one listed city has it */
function settle(){ if (A.city || !$('city').value.trim()) return; const v = $('city').value.trim(), m = findCity(v, STATES, []).filter(h => h.r === 0), own = m.filter(h => !h.town), one = own.length ? own : m; if (one.length === 1) choose(one[0]); }
let towns = 0;
$('city').addEventListener('focus', () => {
  $('city').select(); suggest(); if (innerWidth < 760) $('cityf').scrollIntoView({block: 'start', behavior: 'smooth'});
  if (!towns) towns = fetch((LIVE ? '/ghar/' : '') + 'towns.json').then(r => r.json()).then(l => { loadTowns(l); if (!$('citylist').hidden && !A.city && $('city').value) suggest(); }).catch(() => { towns = 0; });
});
$('city').addEventListener('input', () => { A.city = ''; say(); suggest(); });
$('city').addEventListener('blur', () => { shut(); settle(); });
$('city').addEventListener('keydown', e => {
  const open = !$('citylist').hidden;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) return suggest(); if (!hits.length) return; at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + hits.length) % hits.length;
    each('#citylist [data-i]', l => { const on = +l.dataset.i === at; l.setAttribute('aria-selected', on); if (on) l.scrollIntoView({block: 'nearest'}); }); $('city').setAttribute('aria-activedescendant', 'c-' + at); }
  else if (e.key === 'Enter' && open && (at >= 0 || (!A.city && $('city').value.trim()))) { e.preventDefault(); const h = hits[Math.max(at, 0)]; if (h) choose(h); }
  else if (e.key === 'Escape') shut();
});
$('citylist').addEventListener('mousedown', e => e.preventDefault());   // keeps the box in focus, so the list is still there for the tap
$('citylist').addEventListener('click', e => { const l = e.target.closest('[data-i]'); if (l) { choose(hits[+l.dataset.i]); $('city').blur(); } });
/* asked only on a tap; the nearest city is worked out on this phone */
$('loc').onclick = () => {
  const done = (n, ...c) => { $('loc').disabled = false; say(n, ...c); }, found = (la, lo, w) => { const h = nearestCity(la, lo); if (h.km > 200) return done(T.c_no); A.city = h.city.name; done(w, A.city); cityBox(); fail('err'); keep(); };
  const no = () => LIVE ? done(T.c_no) : found(22.19, 78.76, T.c_try);
  $('loc').disabled = true; say(T.c_wait);
  if (!navigator.geolocation) return no();
  navigator.geolocation.getCurrentPosition(p => found(p.coords.latitude, p.coords.longitude, T.c_loc), no, {timeout: 12000, maximumAge: 6e5});
};

/* picked extras: A.extras holds the calculator's own keys; the modular kitchen tile stands for its two */
const picked = k => A.extras.includes(k === 'mod' ? 'modLow' : k);
function pickExtras(){ const on = k => $('x-' + k).checked; A.extras = T.ex.flatMap(([k]) => !on(k) ? [] : k === 'mod' ? ($('mod-1').checked ? ['modLow', 'modUp'] : ['modLow']) : [k]); }

function draw(){
  each('[data-t]', e => { e._hi ??= e.textContent; e.textContent = L === 'hi' ? e._hi : EN[e.dataset.t]; });
  document.documentElement.lang = L; $('lang').textContent = L === 'hi' ? 'English' : 'हिंदी'; $('lang').lang = L === 'hi' ? 'en' : 'hi';
  cityBox(); $('pw').value = A.w || ''; $('pl').value = A.l || '';
  const n = (a, b, zero) => Array.from({length: b - a + 1}, (_, i) => [a + i, a + i || zero ? (a + i ? a + i : t(T.none)) : a + i]);
  seg('floors', [1, 2, 3, 4, 0].map((v, i) => [v, t(T.floors[i])])); seg('beds', n(1, 5)); seg('cars', n(0, 3, 1)); seg('balconies', n(0, 3, 1)); seg('extra', n(0, 3, 1));
  seg('size', T.sizes.map((s, i) => [i, t(s), `${B.rooms.bed.options[i].join('×')} ${L === 'hi' ? 'और' : 'and'} ${B.rooms.master.options[i].join('×')} ${L === 'hi' ? 'फुट' : 'ft'}`]));
  seg('wall', T.walls.map((s, i) => [i, t(s)]));
  $('g-extras').innerHTML = T.ex.map(([k, w]) => `<label><input type="checkbox" name="x" id="x-${k}" value="${k}"${picked(k) ? ' checked' : ''}><span>${t(w)}</span></label>`).join('');
  $('g-mod').innerHTML = T.mods.map((w, i) => `<label><input type="radio" name="mod" id="mod-${i}" value="${i}"${A.extras.includes('modUp') === !!i ? ' checked' : ''}><span>${t(w)}</span></label>`).join('');
  $('docs').innerHTML = T.docs.map(d => `<button type="button" class="btn" disabled><span>${t(d)}</span><span>PDF</span></button>`).join('') + `<p class="s" id="docn"${LIVE && !(B.docs || []).some(Boolean) ? ' hidden' : ''}>${t(T.docn)}</p>`;
  $('f1t').textContent = t(T.f1t); $('f2t').textContent = t(T.f2t);
  sheet(); slabs(); steps(); answer(); live(); compare(); choice(); if ($('demo') && view === 'answer') demo();
}
function steps(){
  each('[data-step]', e => e.hidden = +e.dataset.step !== step);
  $('stepno').textContent = t(T.step(step)); [...$('bar').children].forEach((b, i) => b.classList.toggle('on', i < step));
  $('back').hidden = step === 1; $('next').textContent = t(step === 3 ? T.last : T.next);
}
/* everything that follows a changed answer */
function live(){
  const plot = A.w * A.l; $('plotnote').textContent = plot ? t(T.plot(nf(plot))) : '';
  const one = A.floors === 1; $('g-balconies').hidden = one; $('balnote').hidden = !one;
  $('g-mod').hidden = !picked('mod');
  house(Q && view !== 'form' ? Q.floors : A.floors || 2);
}
function show(v, focus = true){
  view = v; $('form').hidden = v !== 'form'; $('gate').hidden = v !== 'gate'; $('answer').hidden = v !== 'answer';
  const got = v === 'answer'; $('first').hidden = got; if ($('demo')) { $('demo').hidden = $('kh2').hidden = !got; $('kh1').hidden = got; if (got) demo(); } $('stick').hidden = !got; if (!got) { $('mock').hidden = $('done').hidden = true; }
  $('pay').hidden = !got || !$('mock').hidden || !$('done').hidden;
  slabs(); sheet(); answer(); live();
  if (focus) { $('ask').scrollIntoView({block: 'start'}); if (got) $('answer').focus({preventScroll: true}); }
}
function answer(){
  if (!Q) return;
  $('half').innerHTML = `₹<span class="mask" aria-hidden="true"></span> ${lakhWord()}`;   // before the number the server sends no figure at all
  if (view !== 'answer') { $('range').textContent = ''; return; }
  const [a, b, u] = span(Q.low, Q.high, Q.crore); $('range').textContent = $('st1').textContent = t(T.range(a, b, u));
  $('where').textContent = t(T.where(cityName()));
  const F = T.fact;
  $('facts').innerHTML = [[nf(Q.area) + ' sqft', F[0]], [`${Q.beds}BHK, ${t(T.fl(Q.floors))}`, F[1]]].map(([v, k]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join('');
  const names = Q.picked.filter(k => k !== 'tower' && k !== 'modUp').map(k => k === 'wall' ? T.wall1 : T.ex.find(e => e[0] === (k === 'modLow' ? 'mod' : k))[1]).map(t).join(', ');
  $('plus').hidden = !Q.picked.length; $('plus').textContent = [names && t(T.plus(names)), Q.picked.includes('tower') && t(T.plusT)].filter(Boolean).join(' ');
  const c = Q.changed; $('fit').hidden = !c && !Q.noWall;
  if (!c) $('fit').textContent = Q.noWall ? t(T.nowall) : '';
  if (c) $('fit').textContent = t(T.chg([c.floors != null && t(T.c_floors(c.floors)), c.beds != null && t(T.c_beds(c.beds)), c.cars != null && t(T.c_cars(c.cars)), c.master && t(T.c_rooms), c.tight && t(T.c_tight), c.open != null && t(T.c_open(Math.round(c.open * 100)))].filter(Boolean).join(', ')));
}
/* free, short and full side by side */
function compare(){
  if (!$('cmp')) return; const has = LIVE ? (B.docs || []).filter(Boolean).length === 4 : true, mark = (v, on) => `<td${on ? ' class="on"' : ''}><i class="${v ? 'y' : 'n'}" role="img" aria-label="${t(v ? T.yes : T.no)}"></i></td>`;
  $('cmp').innerHTML = T.cmp.slice(0, has ? undefined : -1).map(([n, ...v]) => `<tr><th scope="row">${t(n)}</th>${v.map((x, i) => mark(x, i === 2)).join('')}</tr>`).join('');
}
/* a text that follows the choice: kept in the two places the language button reads */
const put = (key, [hi, en]) => { EN[key] = en; each(`[data-t="${key}"]`, e => { e._hi = hi; e.textContent = L === 'hi' ? hi : en; }); };
function choice(k = kind){
  if (!$('pick')) return; kind = k;
  put('m_t', T.mock(PRICE[kind])); if ($('done').hidden) put('d_ok', T.got(PRICE[kind]));
}
/* the sliding sample: every page of the full report of a made-up house in another city. Its own small page, fetched only once the budget is on the screen. */
function demo(){
  const box = $('demobox'), f = box.firstChild; if (f?.lang === L) return;
  const n = document.createElement('iframe'); n.lang = L; n.title = t(T.demo); n.src = (LIVE ? '/api/ghar/sample?lang=' : 'sample.html?lang=') + L; box.replaceChildren(n);
}
/* a page tapped in the sample fills the screen; the phone's back key closes it again */
const wide = on => { const f = $('demobox')?.firstChild; if (!f) return; $('demobox').classList.toggle('full', on); document.documentElement.classList.toggle('still', on); f.contentWindow.postMessage({ghar: on ? 'opened' : 'closed'}, location.origin); };
addEventListener('message', e => {
  const f = $('demobox')?.firstChild; if (!f || e.source !== f.contentWindow) return; const m = e.data?.ghar;
  if (m === 'open') { history.pushState({ghar: 1}, ''); wide(true); } else if (m === 'close') { if (history.state?.ghar) history.back(); else wide(false); }
  else if (m === 'pay') { wide(false); if (history.state?.ghar) history.back(); setTimeout(() => $('kh2').scrollIntoView({block: 'start'}), 60); }
});
addEventListener('popstate', () => { if ($('demobox')?.classList.contains('full')) wide(false); });
function slabs(){
  const on = Q && view === 'answer' ? Q.slab : -1, k = v => v / 1e5;
  $('slab').innerHTML = `<li class="h">${T.slabh.map(h => `<span>${t(h)}</span>`).join('')}</li>` + SAVE.slabs.map((s, i) => `<li${i === on ? ' class="on"' : ''}><span>${t(!s.from ? T.under(k(s.to)) : s.to ? T.band(k(s.from), k(s.to)) : T.over(k(s.from)))}</span><b>${t(T.band(k(s.save[0]), k(s.save[1])))}</b></li>`).join('');
}
/* The list over the pay button: four counts of this house are open, the rest are names. The bars and locks stand for figures that never reach this page. */
const LOCK = () => `<svg viewBox="0 0 16 16" width="16" height="16" role="img" aria-label="${t(T.locked)}"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor"/></svg>`;
function sheet(){
  if (!$('sheet')) return;
  const c = view === 'answer' && Q ? Q.counts : null, v = c && [c.cement, c.steel, c.wire.reduce((a, b) => a + b, 0), c.tile];
  $('sheet').innerHTML = T.open.map((n, i) => `<li${c ? ' class="has"' : ''}><span>${t(n)}<small>${t(c && i === 2 ? T.wires(...c.wire) : T.opens[i])}</small></span>${c ? `<b>${t(T.cnt[i](nf(v[i])))}</b>` : '<u></u>'}${LOCK()}</li>`).join('') + T.lock.map(n => `<li><span>${t(n)}</span><u></u>${LOCK()}</li>`).join('');
  $('lines').hidden = !c; $('lines').textContent = c ? t(T.lines(c.lines)) : '';
}

/* the house follows the answers: floors, balconies, cars, wall */
function house(f){
  const W = 400, G = 226, h = f > 3 ? 42 : f > 2 ? 50 : 58, x = 118, w = 176, top = G - 6 - h * f; let o = '';
  const r = (x, y, w, h, c, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" ${e}/>`;
  o += `<circle cx="342" cy="${Math.max(24, top - 6)}" r="17" fill="#ffc36b"/>`;
  o += `<ellipse cx="62" cy="${G - 52}" rx="27" ry="34" fill="#8fb56a"/><ellipse cx="82" cy="${G - 38}" rx="20" ry="24" fill="#7aa356"/>${r(64, G - 28, 6, 28, '#8a5a3c')}`;
  o += r(x - 6, G - 6, w + 12, 6, '#b9a497');
  for (let i = 0; i < f; i++) {
    const y = G - 6 - h * (i + 1), wh = h * .44, wy = y + h * .27;
    o += r(x, y, w, h, i % 2 ? '#fff6ee' : '#fffdfb') + r(x + w * .64, y, w * .36, h, '#f0793f') + r(x - 5, y, w + 10, 5, '#c94a18');
    const win = (a, b) => r(a, wy, b, wh, '#8ccbdc', 'stroke="#5b4636" stroke-width="2"') + `<path d="M${a + b / 2} ${wy}v${wh}" stroke="#5b4636" stroke-width="1.6"/>`;
    o += win(x + 14, 32) + win(x + w * .64 + 18, 28);
    if (!i) o += r(x + 68, y + h * .24, 24, h * .76, '#8a4a26') + `<circle cx="${x + 87}" cy="${y + h * .64}" r="1.8" fill="#ffd9a0"/>`;
    else if (i <= (A.floors === 1 ? 0 : A.balconies)) o += r(x + 58, y + h * .2, 38, h * .8, '#d9ecf0', 'stroke="#5b4636" stroke-width="2"') + `<path d="M${x + 50} ${y + h * .56}h54M${x + 50} ${y + h}v${-h * .44}m9 0v${h * .44}m9 0v${-h * .44}m9 0v${h * .44}m9 0v${-h * .44}m9 0v${h * .44}m9 0v${-h * .44}" stroke="#5b4636" stroke-width="2" fill="none"/>`;
    else o += win(x + 60, 32);
  }
  o += r(x - 7, top - 5, w + 14, 7, '#c94a18') + r(x + 12, top - 28, 28, 20, '#3f342d', 'rx="4"') + `<path d="M${x + 16} ${top - 5}v-4m20 4v-4" stroke="#3f342d" stroke-width="3"/>`;
  if (A.extras.includes('tower')) o += r(x + w - 62, top - 39, 50, 34, '#fff6ee') + r(x + w - 67, top - 43, 60, 5, '#c94a18') + r(x + w - 45, top - 30, 16, 25, '#8a4a26');
  if (A.cars) { const X = 312, y = G - 25;
    o += `<path d="M${X} ${y + 18}v-10q1-5 9-6l9-9q3-3 8-3h15q5 0 8 4l7 8q12 1 13 7v9z" fill="#d63c06"/><path d="M${X + 21} ${y + 2}l6-6h8v6zm18 0v-6h5q3 0 5 3l3 3z" fill="#d9ecf0"/><circle cx="${X + 16}" cy="${y + 19}" r="6.5" fill="#2b221c"/><circle cx="${X + 53}" cy="${y + 19}" r="6.5" fill="#2b221c"/>`; }
  if (A.cars > 1) o += `<g><rect x="328" y="${G - 62}" width="34" height="24" rx="12" fill="#fff"/><text x="345" y="${G - 44}" text-anchor="middle" font-family="Mukta,sans-serif" font-size="16" font-weight="700" fill="#b83a0a">×${A.cars}</text></g>`;
  o += r(0, G, W, 24, '#e9d3c3');
  if (A.wall) { const b = 25, y = G + 24 - b - 1; const seg = (a, c) => r(a, y, c, b, '#f8d9c6') + r(a, y - 4, c, 5, '#c94a18');
    o += seg(A.wall > 1 ? 14 : 40, A.wall > 1 ? 144 : 118) + seg(236, A.wall > 2 ? 150 : 124) + `<path d="M160 ${y + b}v${-b - 3}h74v${b + 3}M172 ${y + b}v-28m12 0v28m13-28v28m13-28v28m12 0v-28" stroke="#3f342d" stroke-width="2.4" fill="none"/>`;
    if (A.wall > 1) o += `<path d="M14 ${y}l24-26v26z" fill="#eec3aa"/>`; if (A.wall > 2) o += `<path d="M386 ${y}l-14-26v26z" fill="#eec3aa"/>`; }
  const cut = Math.max(0, top - 50); $('house').setAttribute('viewBox', `0 ${cut} 400 ${251 - cut}`); $('house').innerHTML = o;
}

const fail = (id, w) => { $(id).textContent = w ? t(w) : ''; $(id).hidden = !w; return !w; };
const phone = v => { let d = v.replace(/\D/g, '').replace(/^0+/, ''); if (d.length > 10 && d.startsWith('91')) d = d.slice(2).replace(/^0+/, ''); return /^[6-9]\d{9}$/.test(d) ? d : null; };
const track = (n, p, id) => { if (window.fbq) window.fbq('track', n, p, id ? {eventID: id} : undefined); };   // same Meta pixel as the rest of the site

$('form').addEventListener('input', e => {
  const {id, name, value} = e.target;
  if (id === 'city') return; if (id === 'pw') A.w = +value; else if (id === 'pl') A.l = +value; else if (name === 'x' || name === 'mod') pickExtras(); else if (name in A) A[name] = +value;
  fail('err'); live(); keep();
});
/* wa = which wording of the WhatsApp line stood under the number box (index.html, q_wa): raise the 2 when the wording changes, also in lib/ghar/server.ts */
/* one question to whoever does the sums: without a number no figure comes back */
async function ask(mobile, ev){
  if (!LIVE) { full = quoteFor(book, A); return publicView(full, SAVE, !!mobile); }
  const r = await fetch('/api/ghar/estimate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({a: A, mobile, name: mobile ? $('nm').value.trim() : undefined, lang: L, ev, wa: mobile && $('waline') ? L + '-2' : undefined})});
  if (!r.ok) throw Error('estimate ' + r.status); return r.json();
}
const busy = async (b, f, err) => { const l = [b].flat().filter(Boolean), off = v => l.forEach(x => x.disabled = v); off(true); try { await f(); } catch (e) { console.error(e); fail(err, e.say || T.e_net); } off(false); };
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (step === 1) { settle(); if (!A.city) { $('city').focus(); return fail('err', T.e_city); } const ok = v => v >= 10 && v <= 200; if (!ok(A.w) || !ok(A.l)) return fail('err', T.e_plot); if (A.w * A.l < 200) return fail('err', T.e_small); }
  fail('err');
  if (step < 3) { step++; steps(); live(); $('ask').scrollIntoView({block: 'start'}); $('stepno').scrollIntoView({block: 'nearest'}); keep(); return; }
  await busy($('next'), async () => {
    const m = phone($('mob').value), r = await ask(m); if (!r.ok) { fail('err', T.e_fit); return; }
    Q = r; show(m ? 'answer' : 'gate'); keep();
  }, 'err');
});
$('back').onclick = () => { step--; fail('err'); steps(); live(); keep(); };
each('[data-edit]', b => b.onclick = () => { if (LIVE) { drop(); tell(null); whole.hidden = true; } step = 1; steps(); show('form'); keep(); });
/* a number the phone fills in by itself comes with +91, 0 or spaces: once it is a full number, the box shows its 10 digits */
['input', 'change'].forEach(k => $('mob').addEventListener(k, () => { const m = phone($('mob').value); if (m && $('mob').value !== m) $('mob').value = m; if (m) fail('err2'); }));
$('gate').addEventListener('submit', async e => {
  e.preventDefault(); const m = phone($('mob').value); if (!m) { $('mob').focus(); return fail('err2', T.e_mob); }
  fail('err2'); await busy($('gate').querySelector('.go'), async () => { const ev = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;   // the server tells Meta the same id, so a lead counts once
    Q = await ask(m, ev); track('Lead', {content_name: 'ghar-kharch'}, ev); show('answer'); keep(); }, 'err2');
});
$('pay').addEventListener('submit', e => {
  e.preventDefault();
  fail('err3'); track('InitiateCheckout', {content_name: NAMES[kind], value: window.GHAR_EXT?.total() ?? PRICE[kind], currency: 'INR'});
  if (LIVE) busy([$('paybtn'), $('payshort')], () => pay(), 'err3'); else { $('pay').hidden = true; $('mock').hidden = false; }
});
/* two buttons, one for each report: the press itself says which one, and the payment opens at once */
if ($('pick')) $('pick').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) choice(b.dataset.kind); });
/* the bar at the foot of the screen rests while the reports themselves are in view */
if (window.IntersectionObserver) new IntersectionObserver(l => $('stick').style.visibility = l.at(-1).isIntersecting ? 'hidden' : '').observe($('buy'));
const post = async (u, b) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)}); if (!r.ok) throw Object.assign(Error(u + ' ' + r.status), r.status === 409 ? {say: T.e_have} : {}); return r.json(); };
/* tells the server how far the payment window got, so the owner can see where buyers stop; it never waits and never stops a payment */
const told = (o, s, e) => { try { fetch('/api/ghar/pay-step', {method: 'POST', keepalive: true, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id: o.id, t: o.token, s, r: e?.reason, d: e?.description})}).catch(() => {}); } catch {} };
/* Facebook's and Instagram's own browsers, and other apps' built-in ones: Razorpay's window may not appear there, so the payment gets a page of its own */
const INAPP = /FBAN|FBAV|FB_IAB|Instagram|; wv\)/i.test(navigator.userAgent);
/* the line above the pay button after an unfinished payment, and the way out when no window shows */
const line = document.createElement('p'), whole = document.createElement('button'); line.className = 's'; line.id = 'again'; line.setAttribute('role', 'status'); line.hidden = whole.hidden = true; line.style.marginBottom = '12px';
whole.type = 'button'; whole.id = 'whole'; whole.className = 'link'; ($('pick') || $('paybtn')).before(line); ($('pick') || $('paybtn')).after(whole);
let said = null; const tell = w => { said = w; line.hidden = !w; line.textContent = w ? t(w) : ''; whole.textContent = t(T.whole); };
whole.onclick = () => { fail('err3'); busy(whole, () => pay(true), 'err3'); };
/* what is needed to stand here again after Razorpay's page. Only in this tab, and gone once it is paid. */
const HOLD = 'ghar-pay', held = () => { try { const h = JSON.parse(sessionStorage.getItem(HOLD)); return h && h.Q && Date.now() - h.at < 6 * 36e5 ? h : null; } catch (e) { return null; } };
const drop = () => { try { sessionStorage.removeItem(HOLD); } catch (e) { /* storage is off */ } };
const hold = o => { try { sessionStorage.setItem(HOLD, JSON.stringify({at: Date.now(), out: 1, Q, A, L, nm: $('nm').value.trim(), mob: $('mob').value, bm: $('bm')?.value, kind, o: {id: o.id, token: o.token, amount: o.amount, short: o.short}})); return true; } catch (e) { return false; } };
const won = o => { drop(); tell(null); whole.hidden = true; order = {orderId: o.id, token: o.token, amount: o.amount, short: o.short}; sold(o.id, o.amount, o.short); finish(); };
/* real payment: server makes the order, Razorpay takes the money, server checks its signature before the report opens */
async function pay(page = INAPP || !window.Razorpay){
  tell(null); const name = $('nm').value.trim(), long = !!window.GHAR_EXT, o = await (window.GHAR_EXT?.order ?? (b => post(kind === 'short' ? '/api/ghar/order-short' : '/api/ghar/order', b)))({lead: Q.lead, name, lang: L, page, long});
  /* kept before the payment window opens: a UPI app can reload this page, and then the report is still found */
  remember({id: o.id, t: o.token, name, v: o.amount, s: o.short}); const ok = () => won(o);
  if (o.url) { hold(o); told(o, 'asked', {reason: window.Razorpay ? 'full_page' : 'full_page_no_script'}); location.href = o.url; return new Promise(r => setTimeout(r, 8000)); }   // the button rests while the page changes
  /* Razorpay's window says "render" once it has drawn itself */
  let seen = false; const drawn = e => { try { if (seen || !/(^|\.)razorpay\.com$/.test(new URL(e.origin).hostname)) return; const m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if ([m?.event, m?.type, m?.action].includes('render')) { seen = true; told(o, 'shown'); } } catch {} };
  window.addEventListener('message', drawn); const slow = setTimeout(() => { if (!seen) whole.textContent = t(T.whole), whole.hidden = false; }, 7000);
  const left = () => { if (!$('done').hidden) return; tell(T.again); whole.hidden = false; };
  try { await new Promise((done, stop) => {
    const z = new Razorpay({key: LIVE.key, order_id: o.orderId, amount: o.amount * 100, currency: 'INR', name: 'SahiKaam', description: o.short ? 'Ghar ke dhanche ki report' : 'Ghar kharch report', prefill: {contact: '+91' + phone($('mob').value)}, theme: {color: '#d63c06'}, config: {display: {language: L}},
      handler: async r => { try { await post('/api/checkout/verify-guest', r); ok(); } catch (e) { if (await isPaid(o.id, o.token)) ok(); else fail('err3', T.e_paid); } done(); }, modal: {ondismiss: async () => { told(o, 'closed'); if (await isPaid(o.id, o.token)) ok(); else left(); done(); }}});
    z.on('payment.failed', r => { told(o, 'failed', r?.error); fail('err3', T.e_pay); }); told(o, 'asked'); z.open();
  }); } catch (e) { told(o, 'blocked', {reason: 'open_error'}); whole.hidden = false; throw e; } finally { clearTimeout(slow); window.removeEventListener('message', drawn); }
}
/* Back from Razorpay's page. The short cookie names the order when Razorpay sent the buyer back; the "back" key brings only what this tab kept. */
async function back(h){
  const c = document.cookie.match(/(?:^|; )ghar_back=(paid|wait)\.([\w-]{36})\.([0-9a-f]{40})/); if (c) document.cookie = 'ghar_back=; Path=/; Max-Age=0';
  if (!c && !h) return;
  const was = kept().find(k => k.id === (c ? c[2] : h.o.id)), o = c ? {id: c[2], token: c[3], amount: was?.v ?? h?.o.amount, short: was?.s ?? h?.o.short} : h.o;
  const see = () => { $('buy').scrollIntoView({block: 'center'}); };
  if (c && !h) {   // another browser or tab: nothing of the estimate is here, but the report is
    const p = await isPaid(o.id, o.token), v = p.amount ?? o.amount, s = p.short ?? o.short;   // what was sold, and for how much, comes from the server
    if (!was) remember({id: o.id, t: o.token, name: '', v, s});
    if (c[1] === 'paid' || p) { if (v) sold(o.id, v, s); setTimeout(() => location.replace(`/ghar-paid/${o.id}/${o.token}`), 700); }
    return;
  }
  if (c && c[1] === 'paid') return won(o);
  if (c) tell(T.wait);
  for (let i = 0; i < (c ? 12 : 1); i++) { if (i) await new Promise(r => setTimeout(r, 3000)); if (await isPaid(o.id, o.token)) return won(o); }
  if (h.out && !c) told(o, 'closed', {reason: 'full_page'});
  try { sessionStorage.setItem(HOLD, JSON.stringify({...h, out: 0})); } catch (e) { /* storage is off */ }
  tell(c ? T.late : T.again); see();
}
/* some browsers bring the page back exactly as it was left */
addEventListener('pageshow', e => { if (!e.persisted) return; const h = held(); if (h) { $('paybtn').disabled = whole.disabled = false; back(h); } });
$('nopay').onclick = () => { $('mock').hidden = true; $('pay').hidden = false; };
const link = o => `/api/ghar/report/${o.orderId}?t=${o.token}`;
const finish = () => {
  if (LIVE) { $('wa').disabled = false; $('wa').onclick = () => { location.href = 'https://wa.me/?text=' + encodeURIComponent(t(T.wat(location.origin + link(order)))); }; } else remember({A: {...A}, name: $('nm').value.trim(), s: order.short});
  const short = !!order?.short; if ($('more')) { $('more').hidden = !short; put('d_ok', T.got(order?.amount ?? PRICE[kind])); } if ($('docs')) $('docs').hidden = short;
  if (LIVE) each('#docs button', (b, i) => { b.hidden = !B.docs[i]; b.disabled = false; b.onclick = () => { location.href = `${link(order)}&f=${i + 1}`; }; });
  $('pay').hidden = $('mock').hidden = true; $('done').hidden = false; $('stick').hidden = true; paid(); $('done').focus(); };
$('paid').onclick = () => { order = {short: kind === 'short', amount: PRICE[kind]}; finish(); };
/* the short report is bought and the full one is wanted too: the same form again */
if ($('more')) $('more').onclick = () => { $('done').hidden = true; $('pay').hidden = $('stick').hidden = false; $('payshort').hidden = $('amt2').hidden = true; choice('full'); $('paybtn').focus(); };
const paid = () => { $('d_h').textContent = t(T.dh($('nm').value.trim())); };
/* the bought report, drawn in its own style box so it cannot disturb the page */
let from = 0;
$('open').onclick = () => { if (LIVE) location.href = link(order); else openSample(full, $('nm').value.trim(), cityName(), order.short); };
function openSample(q, name, city, short){
  const box = $('repbody'), root = box.shadowRoot || box.attachShadow({mode: 'open'});
  root.innerHTML = `<style>${RCSS.replace(/:root/g, ':host').replace(/(^|\n)html\{[^}]*\}/g, '').replace(/(^|\n)body\{/g, '\n:host{display:block;')}</style>${short ? shortBody(q, name, city, REN, L, 4) : reportBody(q, name, city, SAVE, REN, L)}`;
  from = scrollY; $('land').hidden = true; $('rep').hidden = false; scrollTo(0, 0); box.focus({preventScroll: true});
}
/* reports bought on this phone, newest first: found again after a reload. Kept only on the phone. */
const kept = () => { try { return JSON.parse(localStorage.getItem('ghar') || '[]'); } catch (e) { return []; } };
const remember = r => { try { localStorage.setItem('ghar', JSON.stringify([r, ...kept().filter(k => !r.id || k.id !== r.id)].slice(0, 5))); } catch (e) { /* storage is off: the link on WhatsApp still works */ } };
/* the server's word on an order: {paid, amount, short}, or false while it is not paid */
const isPaid = (id, t) => (async () => { try { return (await (await fetch(`/api/ghar/order?id=${id}&t=${t}`)).json()); } catch (e) { return {}; } })().then(p => p.paid === true && p);
/* the sale is told to the pixel once per order, also when a UPI app reloaded the page and it is found only on the next visit */
const sold = (id, value, short) => { const l = kept(), r = l.find(k => k.id === id); if (r?.told) return; track('Purchase', {content_name: NAMES[kindOf(short)], value, currency: 'INR'}, id); if (r) { r.told = 1; try { localStorage.setItem('ghar', JSON.stringify(l)); } catch (e) { /* storage is off */ } } };
let bought = [];
const mineBox = () => { $('mine').hidden = !bought.length; $('mine').innerHTML = `<b>${t(T.mine)}</b>` + bought.map((r, i) => `<button type="button" class="link" data-m="${i}">${esc(t((r.s ? T.minesh : T.mineb)(r.name)))}</button>`).join(''); };
$('mine').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const r = bought[b.dataset.m]; if (LIVE) location.href = link({orderId: r.id, token: r.t}); else openSample(quoteFor(book, r.A), r.name, cityLabel(r.A.city, L), r.s); };
const findBought = async () => { const l = kept(), on = LIVE ? await Promise.all(l.map(r => isPaid(r.id, r.t))) : l.map(r => !!r.A); bought = l.filter((r, i) => on[i]); if (LIVE) l.forEach((r, i) => on[i] && sold(r.id, on[i].amount ?? r.v, on[i].short ?? r.s)); mineBox(); };
$('close').onclick = () => { $('rep').hidden = true; $('land').hidden = false; scrollTo(0, from); };
$('lang').onclick = () => { L = L === 'hi' ? 'en' : 'hi'; draw(); mineBox(); if (!$('done').hidden) paid(); tell(said); keep(); };

/* a paper that is not on the server yet is neither promised nor offered */
const papers = has => { each('[data-t="g4"]', e => e.hidden = !(has[0] && has[1])); each('[data-t="g5"]', e => e.hidden = !(has[2] && has[3])); };

/* answers survive a reload of the sample; the number is not kept */
const keep = () => window.claude?.hot?.snapshot(() => ({A, L, step}));
const boot = async d => {
  const get = async f => (await fetch(f)).json(); if (LIVE) { B = SAVE = await get('/api/ghar/estimate'); papers(B.docs); }
  else { [book, SAVE, REN, RCSS] = await Promise.all([get('rulebook.json'), get('savings.json'), get('report-en.json'), fetch('report.css').then(r => r.text())]); B = formData(book, SAVE); }
  /* the home page sends the plot along: ?w=30&l=50 */
  const from = new URLSearchParams(location.search), side = k => { const v = Math.round(+from.get(k) * 10) / 10; return v >= 10 && v <= 200 ? v : 0; };
  if (side('w') && side('l')) A = {...A, w: side('w'), l: side('l')};
  if (d?.A) { A = {...A, ...d.A}; L = d.L; step = d.step; }
  const h = LIVE ? held() : null;
  if (h) { A = h.A; L = h.L; Q = h.Q; kind = h.kind ?? 'full'; $('nm').value = h.nm; $('mob').value = h.mob; if ($('bm') && h.bm) $('bm').value = h.bm; }
  draw(); show(h ? 'answer' : 'form', false); findBought(); if (LIVE) back(h);
};
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
