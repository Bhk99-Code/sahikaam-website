/* Slides the four sample pages and shows a tapped one large. Runs inside the frame on /ghar-kharch. */
(() => {
  const hi = document.documentElement.lang !== 'en', w = (a, b) => hi ? a : b, el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
  const strip = document.getElementById('strip'), a4 = document.getElementById('a4'), sheets = [...strip.children], N = sheets.length;
  const dots = el('div', {id: 'dots'}), count = el('span'), big = el('div', {id: 'big', hidden: true}), arrow = d => `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d < 0 ? 'M11.5 3.5L6 9l5.5 5.5' : 'M6.5 3.5L12 9l-5.5 5.5'}"/></svg>`;
  const btn = (d, f) => { const b = el('button', {type: 'button', innerHTML: arrow(d), onclick: f}); b.setAttribute('aria-label', d < 0 ? w('पिछला पन्ना', 'Previous page') : w('अगला पन्ना', 'Next page')); return b; };
  const slides = sheets.map((s, i) => { const b = el('div', {className: 'pg', tabIndex: 0}, s); b.setAttribute('role', 'button'); b.setAttribute('aria-label', w(`सैंपल का पन्ना ${i + 1}, बड़ा कीजिए`, `Sample page ${i + 1}, open large`)); b.onclick = () => open(i); b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); } }; return b; });
  strip.append(...slides); dots.append(...slides.map(() => el('i')));
  let at = 0, stopped = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = 0, seen = false;
  const calm = stopped, go = (i, how = calm ? 'auto' : 'smooth') => { const s = slides[i = (i + N) % N]; strip.scrollTo({left: s.offsetLeft - (strip.clientWidth - s.offsetWidth) / 2, behavior: how}); };
  document.body.append(strip, el('div', {id: 'nav'}, btn(-1, () => { stopped = true; go(at - 1); }), dots, count, btn(1, () => { stopped = true; go(at + 1); })), big);
  const tick = () => { count.textContent = `${at + 1} / ${N}`; [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at)); };
  const fit = () => { if (!big.hidden) return; const h = innerHeight - 62, W = Math.min(innerWidth - 64, h / 1.4143), k = W / 794; slides.forEach(s => { s.style.width = W + 'px'; s.style.height = W * 1.4143 + 'px'; s.firstChild.style.transform = `scale(${k})`; }); go(at, 'auto'); };
  strip.addEventListener('scroll', () => { const mid = strip.scrollLeft + strip.clientWidth / 2; at = slides.reduce((b, s, i) => Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid) < Math.abs(slides[b].offsetLeft + slides[b].offsetWidth / 2 - mid) ? i : b, 0); tick(); }, {passive: true});
  /* by itself every 3.5 seconds, only while on the screen; a touch gives 8 quiet seconds, the arrows stop it for good */
  const rest = (ms = 8000) => { wait = Date.now() + ms; };
  ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'focusin'].forEach(k => strip.addEventListener(k, () => rest(), {passive: true}));
  new IntersectionObserver(l => { const on = l.at(-1).isIntersecting; if (on && !seen) rest(2500); seen = on; }, {threshold: .5}).observe(strip);
  setInterval(() => { if (stopped || !seen || !big.hidden || document.hidden || Date.now() < wait) return; go(at + 1); wait = Date.now() + 3400; }, 300);
  /* large view: the same page, laid out for the width of the screen */
  const page = el('div', {id: 'page', tabIndex: -1}), no = el('span'); let cur = 0;
  const bar = el('div', {id: 'bar'}, btn(-1, () => turn(cur - 1)), no, btn(1, () => turn(cur + 1)), el('button', {type: 'button', className: 'x', textContent: w('बंद कीजिए', 'Close'), onclick: () => parent.postMessage({ghar: 'close'}, location.origin)}));
  big.append(bar, page, el('button', {type: 'button', id: 'own', textContent: w('ऐसी रिपोर्ट अपने घर की चाहिए? यहाँ दबाइए', 'Want one for your own house? Tap here'), onclick: () => parent.postMessage({ghar: 'pay'}, location.origin)}));
  const turn = i => { cur = (i + N) % N; const c = sheets[cur].cloneNode(true); c.className = 'lg'; c.removeAttribute('style'); page.replaceChildren(c); page.scrollTop = 0; no.textContent = w(`सैंपल ${cur + 1} / ${N}`, `Sample ${cur + 1} / ${N}`); };
  const open = i => { rest(); parent.postMessage({ghar: 'open'}, location.origin); a4.disabled = true; strip.style.visibility = 'hidden'; big.hidden = false; turn(i); page.focus({preventScroll: true}); };
  const shut = () => { if (big.hidden) return; big.hidden = true; a4.disabled = false; strip.style.visibility = ''; at = cur; tick(); rest(); requestAnimationFrame(fit); setTimeout(fit, 150); };
  addEventListener('message', e => { if (e.source === parent && e.data?.ghar === 'closed') shut(); });
  addEventListener('keydown', e => { if (big.hidden) return; if (e.key === 'Escape') parent.postMessage({ghar: 'close'}, location.origin); else if (e.key === 'ArrowRight') turn(cur + 1); else if (e.key === 'ArrowLeft') turn(cur - 1); });
  addEventListener('resize', fit); fit(); tick(); document.body.dataset.pages = N;
})();
