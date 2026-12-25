{
/* Books with the report, the sample pages, and nothing else: the form, the sums and the payment steps are landing.js, unchanged. */
const $ = i => document.getElementById(i), all = s => document.querySelectorAll(s), en = () => document.documentElement.lang === 'en';
const LIVE = window.GHAR, rs = n => '₹' + n.toLocaleString('en-IN'), REPORT = PRICE.full;
/* today's price of the set: the server writes it into the real page. null = the books cannot be added now, only the report is sold. */
let OFFER = LIVE ? window.GHAR_BOOKS || null : {price: 999, mrp: 10000};
const FINE = [document.querySelector('[data-t=p_fine]').textContent, EN.p_fine];   // the short page's own line, for the report alone
let books = false;
try { books = !!OFFER && sessionStorage.getItem('ghar-books') === '1'; } catch (e) {}

/* a text that depends on the choice: kept in the same two places landing.js reads when the language changes */
const put = (key, hi, eng) => { EN[key] = eng; all(`[data-t="${key}"]`).forEach(e => { e._hi = hi; e.textContent = en() ? eng : hi; }); };
const total = () => REPORT + (books ? OFFER.price : 0);
function show(){
  const r = rs(total());
  $('take-b').hidden = $('b-lead').hidden = $('b-faq').hidden = !OFFER;
  put('x_buy', OFFER ? 'सिर्फ़ रिपोर्ट, या साथ में 7 किताबें' : 'अपने घर की रिपोर्ट लीजिए', OFFER ? 'Only the report, or 7 books with it' : 'Get the report for your house');
  if (OFFER) { all('[data-price=books]').forEach(e => { e.textContent = rs(OFFER.price); }); all('[data-price=both]').forEach(e => { e.textContent = rs(REPORT + OFFER.price); }); $('was').hidden = !OFFER.mrp; $('was').textContent = OFFER.mrp ? rs(OFFER.mrp) : ''; }
  $('take-2').checked = books; $('take-1').checked = !books; $('b-line').hidden = !books; $('total').textContent = r;
  $('bmf').hidden = !books; $('bdone').hidden = !books; if (!books) { $('err4').hidden = true; }
  put('p_btn', books ? `${r} देकर दोनों लीजिए` : `${r} दीजिए और रिपोर्ट लीजिए`, books ? `Pay ${r} for both` : `Pay ${r} and get the report`);
  put('p_fine', books ? 'UPI, कार्ड और नेट बैंकिंग। पैसा दो बार कटे, या रिपोर्ट या किताबें न खुलें और हम ठीक न कर पाएँ, तो पैसा वापस होता है।' : FINE[0], books ? 'UPI, cards and net banking. You get your money back if you are charged twice, or if the report or the books do not open and we cannot fix it.' : FINE[1]);
  put('m_t', `असली साइट पर यहाँ Razorpay की ${r} वाली खिड़की खुलेगी।`, `On the real site, the ${r} Razorpay window opens here.`);
  put('d_ok', `${r} मिल गए`, `${r} received`);
  put('d_note', 'नमूने में रिपोर्ट इसी पेज पर खुलती है। असली साइट पर इसकी PDF डाउनलोड होगी और WhatsApp वाला बटन चलेगा।', 'In this sample the report opens on this page. On the real site its PDF is downloaded, and the WhatsApp button works.');
  $('bsent').textContent = LIVE ? (en() ? `The link to open them has been sent to ${$('bm').value.trim()}. If you do not see it, look in spam too.` : `इन्हें खोलने का लिंक ${$('bm').value.trim()} पर भेजा है। न दिखे तो स्पैम में भी देखिए।`) : (en() ? `On the real site, the link to open them goes to ${$('bm').value.trim()}.` : `असली साइट पर इन्हें खोलने का लिंक ${$('bm').value.trim()} पर जाएगा।`);
  put('st3', books ? `${r} में दोनों लीजिए` : `${rs(REPORT)} की रिपोर्ट`, books ? `Both for ${r}` : `${rs(REPORT)} report`);
}
function choose(v){
  if (!$('mock').hidden) $('nopay').click();          // the amount changed, so the payment step starts again
  books = v; try { sessionStorage.setItem('ghar-books', v ? '1' : '0'); } catch (e) {} show();
}
const locked = () => !$('done').hidden;               // already paid: the choice is over
all('[name=take]').forEach(e => e.addEventListener('change', () => locked() ? show() : choose($('take-2').checked)));
/* the email is asked only with the books, before landing.js looks at the form */
const mail = () => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test($('bm').value.trim());
document.addEventListener('submit', e => {
  if (e.target.id !== 'pay' || !books) return;
  const bad = $('nm').value.trim() && !mail(); $('err4').hidden = !bad; $('err4').textContent = bad ? (en() ? 'Enter a valid email, like name@gmail.com' : 'सही ईमेल लिखिए, जैसे naam@gmail.com') : '';
  if (bad) { e.preventDefault(); e.stopPropagation(); $('bm').focus(); } else show();
}, true);

/* what landing.js asks for on the real site: the total, and the order when the books are in it. An error with .say is shown as it is. */
const say = (...w) => Object.assign(Error(w[1]), {say: w});
window.GHAR_EXT = {total, async order(b){
  const r = await fetch(books ? '/api/ghar/order-books' : '/api/ghar/order', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(books ? {...b, email: $('bm').value.trim(), total: total()} : b)});
  if (r.ok) { show(); return r.json(); }
  const e = await r.json().catch(() => ({}));
  if (e.error === 'price') { OFFER = e.offer; show(); throw say('किताबों का दाम बदल गया है। ऊपर नया कुल देखकर फिर दबाइए।', 'The price of the books has changed. Check the new total above and press again.'); }
  if (e.error === 'no books') { OFFER = null; choose(false); throw say('किताबें अभी साथ में नहीं जुड़ सकतीं। सिर्फ़ रिपोर्ट चुनी है, फिर दबाइए।', 'The books cannot be added right now. Only the report is selected. Press again.'); }
  if (e.error === 'owned') throw say('इस ईमेल पर ये किताबें पहले से हैं। ऊपर सिर्फ़ रिपोर्ट चुनिए, या दूसरा ईमेल लिखिए।', 'This email already has these books. Choose only the report above, or enter another email.');
  if (e.error === 'already paid') throw say('इस हिसाब की रिपोर्ट खरीदी जा चुकी है। पेज दोबारा खोलिए, रिपोर्ट सबसे ऊपर मिलेगी।', 'The report for this estimate is already bought. Open the page again and it will be at the top.');
  throw Error('order ' + r.status);
}};

/* sample pages: one picture per language */
function pics(){ const l = en() ? 'en' : 'hi'; all('[data-page]').forEach(i => { i.src = `${LIVE ? '/api/ghar/page/' : ''}${l}-${i.dataset.page}.jpg`; const s = i.closest('li')?.querySelector('h3'); i.alt = s ? s.textContent : ''; }); }
all('#gal li').forEach(l => l.onclick = () => { const i = l.querySelector('img'); $('zi').src = i.src; $('zi').alt = i.alt; $('zoom').showModal(); $('zi').parentElement.scrollTo(0, 0); });
$('zx').onclick = () => $('zoom').close();
$('zoom').onclick = e => { if (e.target === $('zoom')) $('zoom').close(); };
const onLang = new MutationObserver(() => { pics(); show(); }); onLang.observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
pics(); show();
}
