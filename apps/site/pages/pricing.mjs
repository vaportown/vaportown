// Pricing and the contact form. Owner: the lane `pricing`.
//
// The Worker answers the form with a page from `answer` (apps/web/src/server/contact.ts), so the page and
// the server share one form, one set of limits, and one set of choices.
import { photoBoard } from '../figures/photo-board.mjs';
import { escape, layout, REPO } from '../layout.mjs';

/** The longest value of each field, counted as browsers count `maxlength`. */
export const LIMITS = { name: 100, email: 254, company: 100, message: 5000 };
/** What someone can ask for: the value that the form sends, and the words beside it. */
export const NEEDS = { team: 'Help for a team', license: 'A license to embed or host Vapor' };

const BLANK = { name: '', email: '', company: '', need: '', message: '' };

function form(typed, wrong) {
  const first = Object.keys(BLANK).find((name) => wrong[name]);
  const focus = (name) => (name === first ? ' autofocus' : '');
  const fix = (name) => (wrong[name] ? `<strong id="${name}-fix">${escape(wrong[name])}</strong>` : '');
  const state = (name) => (wrong[name] ? ` aria-invalid="true" aria-describedby="${name}-fix"` : '');
  const line = (name, label, kind) => `<div><label for="${name}">${label}</label>${fix(name)}<input id="${name}" name="${name}" value="${escape(typed[name])}" maxlength="${LIMITS[name]}" ${kind}${state(name)}${focus(name)}></div>`;
  const choices = Object.entries(NEEDS).map(([value, words], i) => `<label><input type="radio" name="need" value="${value}" required${typed.need === value ? ' checked' : ''}${i ? '' : focus('need')}>${words}</label>`);
  // A browser drops the first line break in a text area, so the message starts after one of its own.
  return `<form method="post" action="/api/contact">
${line('name', 'Name', 'autocomplete="name" required')}
${line('email', 'Work email', 'type="email" autocomplete="email" required')}
${line('company', 'Company (optional)', 'autocomplete="organization"')}
<fieldset role="radiogroup"${state('need')}><legend>What do you need?</legend>${fix('need')}${choices.join('')}</fieldset>
<div><label for="message">Message <span>Say how many people would use Vapor, or what you want to build with it.</span></label>${fix('message')}<textarea id="message" name="message" rows="7" maxlength="${LIMITS.message}" required${state('message')}${focus('message')}>\n${escape(typed.message)}</textarea></div>
<div class="trap" aria-hidden="true"><label>Leave this field empty <input name="subject" tabindex="-1" autocomplete="off"></label></div>
<button>Send message</button>
<p>This site sends your message as one email and keeps no copy. <a href="/privacy">Privacy</a></p>
</form>`;
}

/** The part of the page that changes: what happened, then the form with what was typed, or a way to a blank one. */
const part = (note, typed, wrong = {}) => `<div id="answer"><p id="note" tabindex="-1">${escape(note)}</p>${typed ? form(typed, wrong) : '<p><a href="/api/contact">Start a new message</a></p>'}</div>`;

// Shows the answer without leaving the page. Where this can't run, the browser opens the answer as a page.
// An answer that lacks the typed text, such as a page from Cloudflare, opens as a page too, so that Back returns to the text.
const script = `<script>
addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target, button = form.querySelector('button'), shown = document.getElementById('answer');
  button.disabled = true;
  try {
    const reply = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
    const next = new DOMParser().parseFromString(await reply.text(), 'text/html').getElementById('answer');
    if (!next || !reply.ok && !next.querySelector('form')) return form.submit();
    shown.replaceWith(next);
    (next.querySelector('[autofocus]') ?? next.firstChild).focus();
  } catch {
    // The marks belong to an earlier answer, and the text may have changed since then.
    for (const old of form.querySelectorAll('strong')) old.remove();
    for (const old of form.querySelectorAll('[aria-invalid]')) old.removeAttribute('aria-invalid');
    const note = shown.firstChild;
    note.textContent = 'No answer came back, so check your connection and send the message again. Your text is still here.';
    note.focus();
  } finally {
    button.disabled = false;
  }
});
</script>`;

const styles = `
p { text-wrap: pretty; } #note { color: var(--ink); } #note:empty { display: none; }
form { --edge: light-dark(#7d7971, #827e75); display: grid; gap: 24px; max-width: 520px; margin-top: 28px; }
form > div, fieldset { display: grid; gap: 6px; min-width: 0; margin: 0; padding: 0; border: 0; }
label, legend { font-size: 14px; font-weight: 700; }
label span { display: block; font-weight: 400; color: var(--soft); }
fieldset label { display: flex; align-items: center; gap: 10px; min-height: 32px; font-size: 16px; font-weight: 400; }
legend { padding: 0; margin-bottom: 4px; }
form p { margin: 0; font-size: 14px; }
form strong { font-size: 14px; font-weight: 400; }
form strong, #note:has(+ form) { display: flex; gap: 8px; }
form strong::before, #note:has(+ form)::before { content: ''; flex: none; width: 8px; height: 8px; margin-top: calc(0.5lh - 4px); background: var(--mark); }
input, textarea { margin: 0; font: inherit; color: inherit; accent-color: var(--ink); }
input:not([type=radio]), textarea { width: 100%; padding: 9px 12px; background: transparent; border: 1px solid var(--edge); }
form :is(input:not([type=radio]), textarea, button) { border-radius: 8px; }
input[aria-invalid], textarea[aria-invalid] { border-color: var(--mark); }
input[type=radio] { width: 18px; height: 18px; }
textarea { resize: vertical; }
button { justify-self: start; padding: 14px 18px; font: 700 14px/1.2 var(--mono); color: var(--paper); background: var(--ink); border: 1px solid transparent; cursor: pointer; }
button:hover, button:disabled { background: var(--soft); }
.trap { position: absolute; left: -9999px; }`;

/** The page that answers the form. `note` and `typed` are plain text. Without `typed`, the page has no form. */
export const answer = ({ title, note, typed, wrong }) => layout({
  path: '/api/contact', title, description: '', listed: false, styles,
  body: `<h1>${escape(title)}</h1>\n${part(note, typed, wrong)}\n${script}`,
});

// Keep the offer on the static page. The Worker imports only the contact form and its styles.
// spec[ref ui.design.site-and-app]
const offerStyles = `
#hosted-field { margin-top: clamp(24px, 4cqi, 54px); align-items: start; }
#hosted-field h1 { font-size: clamp(40px, 4.1cqi, 54px); line-height: 1.06; letter-spacing: -.065em; text-wrap: balance; margin: 16px 0; }
.field-label { font: 15px/1.5 var(--mono); }
.field-label::before { content: ''; display: inline-block; margin-right: .7em; width: 10px; height: 10px; background: var(--mark); border-radius: 50%; }
.field-lead { font-size: 20px; line-height: 1.45; max-width: 36ch; }
#field-price { display: flex; gap: 10px; margin: 26px 0 0; min-height: 96px; }
#field-price a { flex: 1; min-width: 0; display: grid; align-content: center; gap: 5px; padding: 12px 18px; border-radius: 10px; background: var(--ink); color: var(--paper); font: 15px/1.4 var(--mono); text-decoration: none; }
#field-price a:hover, #field-price a:focus-visible { background: var(--soft); }
#field-price a > span:first-child { display: flex; justify-content: space-between; gap: 6px; }
#field-price a > span:first-child::after { content: '→' / ''; color: light-dark(#ff966e, #ac360d); }
#field-price strong { font: 400 26px/1.2 var(--mono); letter-spacing: -.04em; }
#field-price small { font-size: 14px; }
#field-price a > span { min-width: 0; }
.field-meta { display: flex; align-items: center; gap: 6px; justify-content: space-between; font-size: 15px; }
.field-meta a { display: inline-flex; align-items: center; min-height: 44px; }
#field-saving { color: light-dark(#a7380c, #ff976a); }
.field-terms { color: var(--soft); font-size: 15px; line-height: 1.46; max-width: 52ch; }
#field-sample figcaption, #field-sample li div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
#field-sample figcaption { font: 14px/1.4 var(--mono); padding: 13px 20px; }
#field-sample figcaption span { color: var(--soft); }
.panorama { background: url(/photo.svg) center / cover no-repeat; display: block; width: 100%; height: clamp(108px, 14cqi, 180px); }
#field-sample:not([data-scene=Crop]) .crop-marks,
#field-sample:not([data-scene=Location]) .private-mark,
#field-sample:not([data-scene=Upload]) .upload-mark,
#field-sample:not([data-scene=Upload],[data-scene=Location]) .photo-symbol { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .photo-symbol, .crop-marks { animation: reveal .22s ease-out; }
  @keyframes reveal { from { opacity: 0; } }
}
#field-sample search { margin: 14px 20px 0; display: none; }
#field-sample[data-scene] search { display: block; }
#field-sample label { display: flex; gap: 10px; align-items: center; border: 1px solid light-dark(#888378, #827e75); border-radius: 8px; padding-inline: 12px; }
#field-sample label:focus-within { outline: 2px solid var(--ink); outline-offset: 2px; }
#field-sample input { min-width: 0; min-height: 42px; font: 16px var(--mono); border: none; padding: 0; outline: none; }
#field-sample input::placeholder { color: var(--soft); opacity: 1; }
.topics { display: flex; gap: 0 clamp(6px, 2cqi, 24px); flex-wrap: wrap; align-items: baseline; margin-top: 3px; }
.topics button { border: none; border-bottom: 2px solid transparent; font: 14px/1 var(--mono); padding: 0; min-height: 44px; min-width: 44px; background: none; color: var(--soft); }
.topics button:is(:hover,:focus-visible,[aria-pressed=true]) { color: var(--ink); border-bottom-color: var(--mark); }
.topics .reset { margin-left: auto; text-decoration: underline; text-underline-offset: 3px; }
.topics .reset:disabled { visibility: hidden; }
#field-sample ul { list-style: none; padding: 0; margin: 0; }
#field-sample li, .field-empty { border-top: 1px solid var(--line); padding: 13px 20px; }
#field-sample li div { font: 14px/1.5 var(--mono); }
#field-sample li p { font-size: 17px; line-height: 1.4; margin-top: 4px; }
#field-sample code, #field-sample small { font: 13px/1.4 var(--mono); color: var(--soft); }
#field-sample li strong { display: inline-flex; gap: 9px; align-items: center; }
#field-sample li strong::before { content: ''; width: 9px; height: 9px; border: 1px solid currentColor; border-radius: 50%; }
#field-sample li:nth-child(odd) strong::before { background: var(--mark); border-color: var(--mark); border-radius: 1px; transform: rotate(45deg) scale(.85); }
#field-sample mark { color: var(--ink); background: color-mix(in srgb, var(--mark) 25%, var(--field)); }
.field-empty:empty, .field-return { display: none; }
.field-help { border-block: 1px solid var(--line); padding: 32px 0; margin-top: clamp(36px, 6cqi, 80px); }
.field-help p { margin-top: 8px; color: var(--soft); }
.field-help a { color: var(--ink); }
.page.prose { padding-top: 0; }
@container (max-width: 930px) {
  .field-return { display: flex; min-height: 44px; align-items: center; justify-content: center; font: 14px/1.5 var(--mono); border-top: 1px solid var(--line); }
  .field-help { margin-top: 28px; }
}
@container (max-width: 580px) {
  #hosted-field h1 { font-size: clamp(32px, 10cqi, 46px); margin: 9px 0; }
  .field-lead { font-size: 17px; }
  .field-terms { font-size: 14px; }
  #field-price { min-height: 82px; gap: 8px; margin-top: 16px; }
  #field-price a { padding: 10px 12px; font-size: 14px; }
  #field-price strong { font-size: 22px; }
  #field-price small { font-size: 13px; }
  #field-price.wide strong { font-size: clamp(17px, 6.4cqi, 24px); }
  .field-meta { font-size: 14px; }
  #field-sample figcaption, #field-sample li, .field-empty { padding: 12px 14px; }
  #field-sample search { margin: 12px 14px 0; }
  .topics { justify-content: space-between; }
  .topics .reset { margin-left: 0; }
}
`;

// spec[impl vapor-pro.price.from-billing]
// spec[impl vapor-pro.plans.monthly-annual]
const prices = `<script type="module">
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD',
  minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
fetch('/api/billing/plans', { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(async response => {
  if (!response.ok) return;
  const { ok, plans } = await response.json();
  if (ok !== true || !Array.isArray(plans)) return;
  const price = (id, interval) => plans.find(p => p?.id === id && p.interval === interval &&
    p.currency === 'usd' && Number.isSafeInteger(p.amountCents) && p.amountCents > 0);
  const month = price('monthly', 'month'), year = price('annual', 'year');
  if (!month && !year) return;
  const links = [month, year].filter(Boolean).map(plan => {
    const link = document.getElementById('field-plan').content.firstElementChild.cloneNode(true);
    link.href = '/account?plan=' + plan.id;
    link.firstElementChild.textContent = plan.id === 'monthly' ? 'Monthly' : 'Yearly';
    if (plan.id === 'annual') link.setAttribute('aria-describedby', 'field-saving');
    link.querySelector('strong').textContent = money(plan.amountCents);
    link.querySelector('small').textContent = 'per ' + plan.interval;
    return link;
  });
  const offers = document.getElementById('field-price');
  function show() {
    // A narrow card fits seven characters at the full price size.
    if (links.some(link => link.querySelector('strong').textContent.length > 7)) offers.classList.add('wide');
    offers.replaceChildren(...links);
    const saving = month && year && month.amountCents * 12 - year.amountCents;
    if (saving > 0) document.getElementById('field-saving').textContent = 'Save ' + money(saving) + ' a year';
  }
  // A slow response must not change the destination under a focused link.
  if (offers.matches(':focus-within')) offers.addEventListener('focusout', show, { once: true });
  else show();
}).catch(() => {});
</script>`;

// spec[ref vapor-pro.trial.once] spec[ref field.excludes.raw-files]
export default {
  path: '/pricing',
  title: 'Pricing',
  description: 'Run Vapor and Field locally for free. Compare monthly and yearly plans for Hosted Field, or ask about team support and commercial licenses.',
  full: true,
  script: '/photo-board.js',
  get styles() { return styles + offerStyles; },
  get body() {
    return `<div class="page">
<section class="showcase" id="hosted-field" aria-labelledby="field-title">
<div>
<div class="field-label">Hosted Field · Vapor Pro</div>
<h1 id="field-title">Decisions on any device</h1>
<p class="field-lead">Search saved <a href="/field">Field</a> notes in a browser, even when your laptop is off.</p>
<template id="field-plan"><a><span></span><span><strong></strong> <small></small></span></a></template>
<p id="field-price" aria-live="polite"><a href="/account"><span>Review plans in Account</span> <small>See monthly and yearly prices</small></a></p>
<div class="field-meta"><a href="/account">Open your boards</a><strong id="field-saving"></strong></div>
<p class="field-terms">Prices in USD. 30 days free if eligible. Card required. Renews automatically. Cancel in Account.</p>
${prices}
</div>
${photoBoard()}
</section>
<div class="showcase field-help">
<section>
<h2>10 private boards</h2>
<p>Up to 200 records and 256 KiB each. Choose which records to save and when to update them. <a href="/privacy#hosted-field">Vapor can read saved records</a>.</p>
<p>Download or delete your copies even after cancellation.</p>
</section>
<section>
<h2>Free on your computer</h2>
<p><a href="/field#install">Install Field</a> without a login or card. Move a board yourself with a <a href="/docs/field#transfer">private export</a>.</p>
</section>
</div>
</div>
<div class="page prose">
<h2 id="license">What the license allows</h2>
<p>Use, change, and share <a href="${REPO}">Vapor</a> under <a href="${REPO}/blob/main/LICENSE">FSL-1.1-MIT</a>. Competing commercial uses need a separate license.</p>
<p>Each release becomes MIT after two years.</p>
<h2 id="contact">Enterprise and commercial licenses</h2>
<p>Ask about team support or a license to embed or host Vapor.</p>
${part('', BLANK)}
${script}</div>`;
  },
};
