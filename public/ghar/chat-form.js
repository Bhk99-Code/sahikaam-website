/* The one-page form opened from a WhatsApp chat (app/ghar-chat). FORM = {a: earlier answers or the usual ones, rooms, mob: number needed?} */
{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const A = FORM.a, name = c => cityLabel(c, 'hi', 1), hi = w => w[0];
const seg = (k, l) => { $('g-' + k).innerHTML = l.map(([v, a, b]) => `<label><input type="radio" name="${k}" value="${v}"${A[k] === v ? ' checked' : ''}><span>${a}${b ? `<em>${b}</em>` : ''}</span></label>`).join(''); };
const nums = (a, b) => Array.from({length: b - a + 1}, (_, i) => [a + i, a + i || 'नहीं']);
seg('floors', [1, 2, 3, 4, 0].map((v, i) => [v, hi(T.floors[i])])); seg('beds', nums(1, 5)); seg('cars', nums(0, 3)); seg('balconies', nums(0, 3)); seg('extra', nums(0, 3));
seg('size', T.sizes.map((s, i) => [i, hi(s), `${FORM.rooms[0][i].join('×')} और ${FORM.rooms[1][i].join('×')} फुट`])); seg('wall', T.walls.map((s, i) => [i, hi(s)]));
$('g-extras').innerHTML = T.ex.map(([k, w]) => `<label><input type="checkbox" value="${k}"${A.extras.includes(k === 'mod' ? 'modLow' : k) ? ' checked' : ''}><span>${hi(w)}</span></label>`).join('');
$('g-mod').innerHTML = T.mods.map((w, i) => `<label><input type="radio" name="mod" value="${i}"${A.extras.includes('modUp') === !!i ? ' checked' : ''}><span>${hi(w)}</span></label>`).join('');
$('topcity').innerHTML = POPULAR.slice(0, 6).map(([c]) => `<button type="button" data-c="${c}">${name(c)}</button>`).join('');
$('topplot').innerHTML = [[20, 50], [25, 50], [30, 40], [30, 50], [40, 60]].map(([w, l]) => `<button type="button" data-p="${w}x${l}">${w}×${l}</button>`).join('');
$('pw').value = A.w || ''; $('pl').value = A.l || ''; $('mobf').hidden = !FORM.mob;
const chosen = k => +document.querySelector(`input[name=${k}]:checked`).value;
function marks(){
  document.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === A.city)); document.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === `${+$('pw').value}x${+$('pl').value}`));
  $('balf').hidden = chosen('floors') === 1; $('g-mod').hidden = !document.querySelector('#g-extras [value=mod]').checked;
}
/* city: type in Hindi or English, or tap one */
let hits = [], at = -1, towns = 0;
const shut = () => { $('citylist').hidden = true; at = -1; $('city').setAttribute('aria-expanded', 'false'); $('city').removeAttribute('aria-activedescendant'); };
function choose(h){ A.city = h.city.name; $('city').value = name(A.city); $('citynote').textContent = h.town ? hi(T.c_near(h.town, name(A.city))) : ''; $('err').textContent = ''; shut(); marks(); }
function suggest(){
  const v = A.city ? '' : $('city').value.trim(); at = -1; if (!v) return shut();
  hits = findCity(v, STATES, POPULAR.map(p => p[0]));
  $('citylist').innerHTML = hits.map((h, i) => `<li role="option" id="c-${i}" data-i="${i}" aria-selected="false"><b>${esc(h.town || name(h.city.name))}</b><span>${esc(h.town ? hi(T.c_by(name(h.city.name))) : h.city.state)}</span></li>`).join('') || `<li class="h" role="presentation">${hi(T.c_none)}</li>`;
  $('citylist').hidden = false; $('city').setAttribute('aria-expanded', 'true');
}
$('city').onfocus = () => { $('city').select(); towns ||= fetch('/ghar/towns.json').then(r => r.json()).then(l => { loadTowns(l); if (document.activeElement === $('city')) suggest(); }).catch(() => { towns = 0; }); };
$('city').oninput = () => { A.city = ''; $('citynote').textContent = ''; marks(); suggest(); };
const settle = () => { const v = $('city').value.trim(); if (A.city || !v) return; const m = findCity(v, STATES, []).filter(h => h.r === 0), own = m.filter(h => !h.town), l = own.length ? own : m; if (l.length === 1) choose(l[0]); };
$('city').onblur = () => { shut(); settle(); };
$('city').onkeydown = e => {
  const open = !$('citylist').hidden;
  if (open && hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + hits.length) % hits.length; document.querySelectorAll('#citylist [data-i]').forEach(l => l.setAttribute('aria-selected', +l.dataset.i === at)); $('c-' + at).scrollIntoView({block: 'nearest'}); $('city').setAttribute('aria-activedescendant', 'c-' + at); }
  else if (e.key === 'Enter') { e.preventDefault(); if (open && hits.length) { choose(hits[Math.max(at, 0)]); $('city').blur(); } }
  else if (e.key === 'Escape') shut();
};
$('citylist').onmousedown = e => e.preventDefault();
$('citylist').onclick = e => { const l = e.target.closest('[data-i]'); if (l) { choose(hits[+l.dataset.i]); $('city').blur(); } };
$('topcity').onclick = e => { const b = e.target.closest('[data-c]'); if (b) choose({city: CITY.find(c => c.name === b.dataset.c)}); };
$('topplot').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { [$('pw').value, $('pl').value] = b.dataset.p.split('x'); $('err').textContent = ''; marks(); } };
$('more').onclick = () => { $('rest').hidden = !$('rest').hidden; $('more').setAttribute('aria-expanded', !$('rest').hidden); };
if (A.extras.length) $('more').click();
$('form').addEventListener('input', () => { $('err').textContent = ''; marks(); });
if (A.city) choose({city: CITY.find(c => c.name === A.city)}); else marks();

const fail = (w, el) => { $('err').textContent = w; if (el) { el.focus({preventScroll: true}); el.scrollIntoView({block: 'center'}); } };
$('form').onsubmit = async e => {
  e.preventDefault(); settle(); fail('');
  const a = {city: A.city, w: +$('pw').value, l: +$('pl').value, extras: []};
  for (const k of ['floors', 'beds', 'cars', 'size', 'balconies', 'extra', 'wall']) a[k] = chosen(k);
  document.querySelectorAll('#g-extras input:checked').forEach(x => a.extras.push(...(x.value === 'mod' ? chosen('mod') ? ['modLow', 'modUp'] : ['modLow'] : [x.value])));
  if (!a.city) return fail('अपना शहर चुनिए।', $('city'));
  if ([a.w, a.l].some(v => !(v >= 10 && v <= 200))) return fail(hi(T.e_plot), $('pw')); if (a.w * a.l < 200) return fail(hi(T.e_small), $('pw'));
  const mobile = $('mob').value.replace(/\D/g, ''); if (FORM.mob && mobile.length < 10) return fail('10 अंक का मोबाइल नंबर लिखिए।', $('mob'));
  $('send').disabled = true; $('send').textContent = 'बजट बन रहा है...';
  let r = null; try { const x = await fetch('/api/ghar/chat-form', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id: location.pathname.split('/').pop(), a, mobile})}); r = await x.json(); } catch { /* said below */ }
  $('send').disabled = false; $('send').textContent = 'बजट देखिए';
  if (!r?.money) return fail(r?.error === 'fit' ? hi(T.e_fit) : r?.error === 'mobile' ? '10 अंक का मोबाइल नंबर सही से लिखिए।' : r?.error === 'old' ? 'यह लिंक पुराना हो गया है। WhatsApp पर Hi लिखिए, नया लिंक मिल जाएगा।' : 'बजट नहीं बन पाया। इंटरनेट देखकर फिर कोशिश कीजिए।');
  $('dt').textContent = r.sent ? 'बजट चैट में भेज दिया' : 'आपका बजट तैयार है'; $('sum').textContent = r.money; $('house').textContent = r.house;
  $('dn').textContent = r.sent ? 'चैट में पूरी जानकारी और रिपोर्ट का बटन है।' : 'चैट में नहीं भेज पाए। WhatsApp पर "बजट" लिखिए, वहीं से आगे बढ़ेंगे।';
  if (r.chat) $('back').href = 'https://wa.me/' + r.chat; else $('back').hidden = true;
  $('form').hidden = true; $('done').hidden = false; scrollTo(0, 0); $('done').focus({preventScroll: true});
};
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
}
