{
const $ = i => document.getElementById(i), each = (s, f) => document.querySelectorAll(s).forEach(f);
const nf = n => Math.round(n).toLocaleString('en-IN'), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/* window.GHAR = {key} on the real site: answers go to the server. Without it this is the sample, worked out in the browser. */
const LIVE = window.GHAR;
let L = 'hi', B, SAVE, book, REN, RCSS, Q = null, full = null, order = null, view = 'form', step = 1;
let A = {city: '', w: 0, l: 0, floors: 2, beds: 3, cars: 1, balconies: 1, extra: 1, size: 1, wall: 1};
const t = w => w[L === 'hi' ? 0 : 1], lakhWord = () => L === 'hi' ? 'लाख' : 'lakh', crWord = () => L === 'hi' ? 'करोड़' : 'crore';
/* money as people say it: half lakhs, or crore with two places */
const half = v => String(Math.round(v / 5e4) / 2), cr = v => String(+(v / 1e7).toFixed(2));
const span = (a, b, big = b >= 1e7) => big ? [cr(a), cr(b), crWord()] : [half(a), half(b), lakhWord()];
const to = () => L === 'hi' ? 'से' : 'to';

function seg(k, list){
  $('g-' + k).innerHTML = list.map(([v, a, b]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}"${A[k] === v ? ' checked' : ''}><span>${a}${b ? `<em>${b}</em>` : ''}</span></label>`).join('');
}
function cities(){
  const hi = L === 'hi', opt = (v, n) => `<option value="${esc(v)}"${v === A.city ? ' selected' : ''}>${esc(n)}</option>`, top = POPULAR.map(p => p[0]);
  $('city').innerHTML = `<option value=""${A.city ? '' : ' selected'} disabled>${t(T.pick)}</option><optgroup label="${t(T.popular)}">${POPULAR.map(p => opt(p[0], hi ? p[1] : p[0])).join('')}</optgroup>` +
    Object.entries(B.cities.states).map(([s, l]) => { const r = l.filter(c => !top.includes(c[0])); return r.length ? `<optgroup label="${hi ? s : STATES[s] || s}">${r.map(c => opt(c[0], c[0])).join('')}</optgroup>` : ''; }).join('');
}
const cityName = () => { const p = POPULAR.find(p => p[0] === A.city); return L === 'hi' && p ? p[1] : A.city; };

function draw(){
  each('[data-t]', e => { e._hi ??= e.textContent; e.textContent = L === 'hi' ? e._hi : EN[e.dataset.t]; });
  document.documentElement.lang = L; $('lang').textContent = L === 'hi' ? 'English' : 'हिंदी'; $('lang').lang = L === 'hi' ? 'en' : 'hi';
  cities(); $('pw').value = A.w || ''; $('pl').value = A.l || '';
  const n = (a, b, zero) => Array.from({length: b - a + 1}, (_, i) => [a + i, a + i || zero ? (a + i ? a + i : t(T.none)) : a + i]);
  seg('floors', [1, 2, 3, 4, 0].map((v, i) => [v, t(T.floors[i])])); seg('beds', n(1, 5)); seg('cars', n(0, 3, 1)); seg('balconies', n(0, 3, 1)); seg('extra', n(0, 3, 1));
  seg('size', T.sizes.map((s, i) => [i, t(s), `${B.rooms.bed.options[i].join('×')} ${L === 'hi' ? 'और' : 'and'} ${B.rooms.master.options[i].join('×')} ${L === 'hi' ? 'फुट' : 'ft'}`]));
  seg('wall', T.walls.map((s, i) => [i, t(s)]));
  $('docs').innerHTML = T.docs.map(d => `<button type="button" class="btn" disabled><span>${t(d)}</span><span>PDF</span></button>`).join('');
  $('f1t').textContent = t(T.f1t); $('f2t').textContent = t(T.f2t);
  sheet(); slabs(); steps(); answer(); live();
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
  house(Q && view !== 'form' ? Q.floors : A.floors || 2);
}
function show(v, focus = true){
  view = v; $('form').hidden = v !== 'form'; $('gate').hidden = v !== 'gate'; $('answer').hidden = v !== 'answer';
  const got = v === 'answer'; $('first').hidden = got; $('stick').hidden = !got; if (!got) { $('mock').hidden = $('done').hidden = true; }
  $('pay').hidden = !got || !$('mock').hidden || !$('done').hidden;
  slabs(); answer(); live();
  if (focus) { $('ask').scrollIntoView({block: 'start'}); if (got) $('answer').focus({preventScroll: true}); }
}
function answer(){
  if (!Q) return;
  const [a, b, u] = span(Q.low, Q.high || 0, Q.crore);
  $('half').innerHTML = `${t(T.from(a))} <span class="mask" aria-hidden="true"></span> ${u}`;
  if (view !== 'answer') { $('range').textContent = ''; return; }          // the full figure is written only after the number
  $('range').textContent = `₹${a} ${to()} ${b} ${u}`; $('st1').textContent = `₹${a} ${to()} ${b} ${u}`;
  $('where').textContent = t(T.where(cityName()));
  const F = T.fact;
  $('facts').innerHTML = [[nf(Q.area) + ' sqft', F[0]], [`${Q.beds}BHK, ${t(T.fl(Q.floors))}`, F[1]], ['₹' + nf(Math.round(Q.psf / 10) * 10), F[2]]].map(([v, k]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join('');
  const c = Q.changed; $('fit').hidden = !c && !Q.noWall;
  if (!c) $('fit').textContent = Q.noWall ? t(T.nowall) : '';
  if (c) $('fit').textContent = t(T.chg([c.floors != null && t(T.c_floors(c.floors)), c.beds != null && t(T.c_beds(c.beds)), c.cars != null && t(T.c_cars(c.cars)), c.master && t(T.c_rooms), c.tight && t(T.c_tight), c.open != null && t(T.c_open(Math.round(c.open * 100)))].filter(Boolean).join(', ')));
  const s = SAVE.slabs[Q.slab]; $('saveline').textContent = `₹${s.save[0] / 1e5} ${to()} ${s.save[1] / 1e5} ${lakhWord()}`;
}
function slabs(){
  const on = Q && view === 'answer' ? Q.slab : -1, k = v => v / 1e5;
  $('slab').innerHTML = `<li class="h">${T.slabh.map(h => `<span>${t(h)}</span>`).join('')}</li>` + SAVE.slabs.map((s, i) => `<li${i === on ? ' class="on"' : ''}><span>${t(!s.from ? T.under(k(s.to)) : s.to ? T.band(k(s.from), k(s.to)) : T.over(k(s.from)))}</span><b>${t(T.band(k(s.save[0]), k(s.save[1])))}</b></li>`).join('');
}
function sheet(){
  $('sheet').innerHTML = T.parts.map((p, i) => i ? `<li><i>${i + 1}</i><span>${t(p)}</span><u></u></li>`
    : `<li><i>1</i><b>${t(p)}</b><u></u></li><li class="open">${T.rows.map(r => `<div class="row"><span>${t(r)}</span><u></u></div>`).join('')}</li>`).join('');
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
  if (A.cars) { const X = 312, y = G - 25;
    o += `<path d="M${X} ${y + 18}v-10q1-5 9-6l9-9q3-3 8-3h15q5 0 8 4l7 8q12 1 13 7v9z" fill="#d63c06"/><path d="M${X + 21} ${y + 2}l6-6h8v6zm18 0v-6h5q3 0 5 3l3 3z" fill="#d9ecf0"/><circle cx="${X + 16}" cy="${y + 19}" r="6.5" fill="#2b221c"/><circle cx="${X + 53}" cy="${y + 19}" r="6.5" fill="#2b221c"/>`; }
  if (A.cars > 1) o += `<g><rect x="328" y="${G - 62}" width="34" height="24" rx="12" fill="#fff"/><text x="345" y="${G - 44}" text-anchor="middle" font-family="Mukta,sans-serif" font-size="16" font-weight="700" fill="#b83a0a">×${A.cars}</text></g>`;
  o += r(0, G, W, 24, '#e9d3c3');
  if (A.wall) { const b = 25, y = G + 24 - b - 1; const seg = (a, c) => r(a, y, c, b, '#f8d9c6') + r(a, y - 4, c, 5, '#c94a18');
    o += seg(A.wall > 1 ? 14 : 40, A.wall > 1 ? 144 : 118) + seg(236, A.wall > 2 ? 150 : 124) + `<path d="M160 ${y + b}v${-b - 3}h74v${b + 3}M172 ${y + b}v-28m12 0v28m13-28v28m13-28v28m12 0v-28" stroke="#3f342d" stroke-width="2.4" fill="none"/>`;
    if (A.wall > 1) o += `<path d="M14 ${y}l24-26v26z" fill="#eec3aa"/>`; if (A.wall > 2) o += `<path d="M386 ${y}l-14-26v26z" fill="#eec3aa"/>`; }
  const cut = Math.max(0, top - 40); $('house').setAttribute('viewBox', `0 ${cut} 400 ${251 - cut}`); $('house').innerHTML = o;
}

const fail = (id, w) => { $(id).textContent = w ? t(w) : ''; $(id).hidden = !w; return !w; };
const phone = v => { let d = v.replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : null; };
const track = (n, p) => { if (window.fbq) window.fbq('track', n, p); };   // same Meta pixel as the rest of the site

$('form').addEventListener('input', e => {
  const {id, name, value} = e.target;
  if (id === 'city') A.city = value; else if (id === 'pw') A.w = +value; else if (id === 'pl') A.l = +value; else if (name in A) A[name] = +value;
  fail('err'); live(); keep();
});
/* one question to whoever does the sums: without a number only the lower end comes back */
async function ask(mobile){
  if (!LIVE) { full = quoteFor(book, A); return publicView(full, SAVE, !!mobile); }
  const r = await fetch('/api/ghar/estimate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({a: A, mobile, lang: L})});
  if (!r.ok) throw Error('estimate ' + r.status); return r.json();
}
const busy = async (b, f, err) => { b.disabled = true; try { await f(); } catch (e) { console.error(e); fail(err, T.e_net); } b.disabled = false; };
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (step === 1) { if (!A.city) { $('city').focus(); return fail('err', T.e_city); } const ok = v => v >= 10 && v <= 200; if (!ok(A.w) || !ok(A.l)) return fail('err', T.e_plot); if (A.w * A.l < 200) return fail('err', T.e_small); }
  fail('err');
  if (step < 3) { step++; steps(); live(); $('ask').scrollIntoView({block: 'start'}); $('stepno').scrollIntoView({block: 'nearest'}); keep(); return; }
  await busy($('next'), async () => {
    const m = phone($('mob').value), r = await ask(m); if (!r.ok) { fail('err', T.e_fit); return; }
    Q = r; show(m ? 'answer' : 'gate'); keep();
  }, 'err');
});
$('back').onclick = () => { step--; fail('err'); steps(); live(); keep(); };
each('[data-edit]', b => b.onclick = () => { step = 1; steps(); show('form'); keep(); });
$('gate').addEventListener('submit', async e => {
  e.preventDefault(); const m = phone($('mob').value); if (!m) { $('mob').focus(); return fail('err2', T.e_mob); }
  fail('err2'); await busy($('gate').querySelector('.go'), async () => { Q = await ask(m); track('Lead', {content_name: 'ghar-kharch'}); show('answer'); keep(); }, 'err2');
});
$('pay').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('nm').value.trim()) { $('nm').focus(); return fail('err3', T.e_name); }
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test($('em').value.trim())) { $('em').focus(); return fail('err3', T.e_mail); }
  fail('err3'); track('InitiateCheckout', {content_name: 'ghar-kharch-report', value: 499, currency: 'INR'});
  if (LIVE) busy($('paybtn'), pay, 'err3'); else { $('pay').hidden = true; $('mock').hidden = false; }
});
const post = async (u, b) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)}); if (!r.ok) throw Error(u + ' ' + r.status); return r.json(); };
/* real payment: server makes the order, Razorpay takes the money, server checks its signature before the report opens */
async function pay(){
  const email = $('em').value.trim(), o = await post('/api/ghar/order', {lead: Q.lead, name: $('nm').value.trim(), email, lang: L});
  await new Promise((done, stop) => {
    const z = new Razorpay({key: LIVE.key, order_id: o.orderId, amount: o.amount * 100, currency: 'INR', name: 'SahiKaam', description: 'Ghar kharch report', prefill: {email, contact: '+91' + phone($('mob').value)}, theme: {color: '#d63c06'},
      handler: async r => { try { order = await post('/api/checkout/verify-guest', r); track('Purchase', {content_name: 'ghar-kharch-report', value: o.amount, currency: 'INR'}); finish(); done(); } catch (e) { fail('err3', T.e_paid); done(); } }, modal: {ondismiss: done}});
    z.on('payment.failed', () => fail('err3', T.e_pay)); z.open();
  });
}
$('nopay').onclick = () => { $('mock').hidden = true; $('pay').hidden = false; };
const finish = () => {
  if (LIVE) each('#docs button', (b, i) => { b.hidden = !B.docs[i]; b.disabled = false; b.onclick = () => { location.href = `/api/ghar/report/${order.orderId}?t=${order.token}&f=${i + 1}`; }; });
  $('pay').hidden = $('mock').hidden = true; $('done').hidden = false; $('stick').hidden = true; paid(); $('done').focus(); };
$('paid').onclick = finish;
const paid = () => { $('d_h').textContent = t(T.dh($('nm').value.trim())); $('d_mail').textContent = t((LIVE ? T.dmlive : T.dm)($('em').value.trim())); };
/* the bought report, drawn in its own style box so it cannot disturb the page */
let from = 0;
$('open').onclick = () => {
  if (LIVE) { location.href = `/api/ghar/report/${order.orderId}?t=${order.token}`; return; }
  const box = $('repbody'), root = box.shadowRoot || box.attachShadow({mode: 'open'});
  root.innerHTML = `<style>${RCSS.replace(/:root/g, ':host').replace(/(^|\n)html\{[^}]*\}/g, '').replace(/(^|\n)body\{/g, '\n:host{display:block;')}</style>${reportBody(full, $('nm').value.trim(), cityName(), SAVE, REN, L)}`;
  from = scrollY; $('land').hidden = true; $('rep').hidden = false; scrollTo(0, 0); box.focus({preventScroll: true});
};
$('close').onclick = () => { $('rep').hidden = true; $('land').hidden = false; scrollTo(0, from); };
$('lang').onclick = () => { L = L === 'hi' ? 'en' : 'hi'; draw(); if (!$('done').hidden) paid(); keep(); };

/* a paper that is not on the server yet is neither promised nor offered */
const papers = has => { document.querySelector('[data-t="g4"]').hidden = !(has[0] && has[1]); document.querySelector('[data-t="g5"]').hidden = !(has[2] && has[3]); };

/* answers survive a reload of the sample; number, name and email are not kept */
const keep = () => window.claude?.hot?.snapshot(() => ({A, L, step}));
const boot = async d => {
  const get = async f => (await fetch(f)).json(); if (LIVE) { B = SAVE = await get('/api/ghar/estimate'); papers(B.docs); }
  else { [book, SAVE, REN, RCSS] = await Promise.all([get('rulebook.json'), get('savings.json'), get('report-en.json'), fetch('report.css').then(r => r.text())]); B = formData(book, SAVE); }
  /* the home page sends the plot along: ?w=30&l=50 */
  const from = new URLSearchParams(location.search), side = k => { const v = Math.round(+from.get(k) * 10) / 10; return v >= 10 && v <= 200 ? v : 0; };
  if (side('w') && side('l')) A = {...A, w: side('w'), l: side('l')};
  if (d?.A) { A = {...A, ...d.A}; L = d.L; step = d.step; }
  draw(); show('form', false);
};
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
