// Pricing and the contact form. Owner: the lane `pricing`.
//
// The Worker answers the form with a page from `answer` (apps/web/src/server/contact.ts), so the page and
// the server share one form, one set of limits, and one set of choices.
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
.field-grid { max-width: 1080px; margin: 0 auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(40px, 6cqi, 84px); }
#hosted-field { margin-top: clamp(32px, 5cqi, 72px); align-items: center; }
#hosted-field h1 { margin: 14px 0; font-size: clamp(38px, 4.1cqi, 50px); letter-spacing: -.05em; }
.field-label { color: var(--soft); font: 14px/1.5 var(--mono); }
.field-lead { font-size: 19px; line-height: 1.5; }
#field-price { display: flex; gap: 12px; margin-top: 24px; min-height: 110px; }
#field-price a { flex: 1; min-width: 0; display: grid; align-content: center; gap: 6px; padding: 14px 18px; border-radius: 10px; background: var(--ink); color: var(--paper); font: 15px/1.4 var(--mono); text-decoration: none; }
#field-price a:hover, #field-price a:focus-visible { background: var(--soft); }
#field-price a > span:first-child { display: flex; justify-content: space-between; gap: 6px; }
#field-price a > span:first-child::after { content: '→' / ''; }
#field-price strong { font: 400 26px/1.3 var(--mono); letter-spacing: -.04em; }
#field-price small { display: inline-block; font-size: 14px; }
#field-price a > span { min-width: 0; }
.field-meta, .field-meta span { display: flex; align-items: center; gap: 0 12px; color: var(--soft); font-size: 15px; line-height: 1.4; }
.field-meta { justify-content: space-between; margin: 4px 0; }
#field-saving:empty { display: none; }
.field-meta span { flex-wrap: wrap; justify-content: end; text-align: right; }
.field-meta a { color: var(--ink); display: inline-flex; align-items: center; min-height: 44px; flex-shrink: 0; }
.field-terms { color: var(--soft); font-size: 15px; }
#field-sample { margin: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--field); }
#field-sample figcaption, #field-sample li { padding: 18px 22px; }
#field-sample li { display: grid; gap: 6px; border-top: 1px solid var(--line); }
#field-sample figcaption { font: 16px/1.5 var(--mono); }
#field-sample search { margin: 0 22px; }
#field-sample input { min-height: 44px; font: 16px var(--mono); border: 1px solid light-dark(#7d7971, #827e75); border-radius: 8px; }
#field-sample input::placeholder { color: var(--soft); opacity: 1; }
#field-sample button { min-height: 44px; padding: 0; color: var(--ink); background: none; font-weight: 400; text-decoration: underline; text-underline-offset: 3px; }
#field-sample button:hover { text-decoration-thickness: 2px; }
#field-sample button:focus-visible { outline-offset: -2px; }
#field-sample ul { list-style: none; padding: 0; margin: 0; }
#field-sample code { font: inherit; color: var(--ink); }
#field-sample mark { color: var(--ink); background: color-mix(in srgb, var(--mark) 25%, var(--field)); }
.field-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 12px; }
.field-matches { display: grid; }
.field-matches > * { grid-area: 1 / 1; }
.field-matches li[aria-hidden] { visibility: hidden; order: 1; }
.field-matches ul { display: flex; flex-direction: column; }
.field-empty:empty { display: none; }
.field-empty { padding: 18px 22px; border-top: 1px solid var(--line); }
.field-return { display: none; }
.field-help { border-block: 1px solid var(--line); padding: 28px 0; margin-top: 48px; }
.field-help p { margin-top: 10px; color: var(--soft); }
.field-help a { color: var(--ink); }
.page.prose { padding-top: 0; }
@media (scripting: none) { #field-sample search { display: none; } }
@container (max-width: 920px) {
  .field-grid { grid-template-columns: minmax(0, 1fr); max-width: 640px; gap: 28px; }
  .field-return { display: flex; min-height: 44px; align-items: center; justify-content: center; font: 14px/1.5 var(--mono); border-top: 1px solid var(--line); }
  .field-help { margin-top: 28px; }
}
@container (max-width: 460px) {
  #hosted-field h1 { font-size: clamp(28px, 9.5cqi, 36px); }
  .field-lead { font-size: 17px; }
  #field-price { min-height: 114px; gap: 8px; margin-top: 18px; }
  #field-price a { padding: 12px; }
  #field-price small { display: block; }
  #field-price.wide strong { font-size: clamp(18px, 6.4cqi, 26px); }
  #field-sample figcaption, #field-sample li, .field-empty { padding: 14px; }
  #field-sample figcaption { font-size: 14px; }
  #field-sample search { margin: 0 14px; }
  #field-sample search .field-row { font-size: 13px; gap: 0 6px; }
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

// Keep search outside the form so pressing Enter cannot send a query.
const sample = `<figure id="field-sample">
<figcaption class="field-row"><span>Sample board</span><code>src/upload.rs</code></figcaption>
<search>
<label for="field-search" class="unseen">Search sample board</label>
<input id="field-search" type="search" placeholder="Search this board" autocomplete="off" autocapitalize="off" spellcheck="false">
<div class="field-label field-row"><span role="status"></span><button type="button">Find “retrying”</button></div>
</search>
<div class="field-matches">
<ul aria-label="Decisions and notes">
<li><div class="field-label field-row"><strong>Decision</strong> <code>upload.retry</code></div> <p>Wait for the lock before retrying.</p></li>
<li><div class="field-label field-row"><strong>Note</strong> <code>upload.retry</code></div> <p>The previous attempt holds the lock.</p></li>
</ul>
<div class="field-empty"></div>
</div>
<a class="field-return" href="#hosted-field">Review plans</a>
</figure>
<script type="module">
const board = document.getElementById('field-sample');
const search = board.querySelector('input');
const button = board.querySelector('button');
const example = button.textContent;
const rows = board.querySelectorAll('li');
function highlight(node, query) {
  const text = node.textContent;
  const start = query ? text.toLowerCase().indexOf(query) : -1;
  if (start < 0) {
    node.textContent = text;
    return false;
  }
  const match = document.createElement('mark');
  match.textContent = text.slice(start, start + query.length);
  node.replaceChildren(text.slice(0, start), match, text.slice(start + query.length));
  return true;
}
function filter() {
  const query = search.value.trim().toLowerCase();
  const path = highlight(board.querySelector('figcaption code'), query);
  let count = 0;
  for (const row of rows) {
    const topic = highlight(row.querySelector('code'), query);
    const text = highlight(row.querySelector('p'), query);
    if (!query || path || topic || text) {
      row.removeAttribute('aria-hidden');
      count++;
    } else row.setAttribute('aria-hidden', 'true');
  }
  board.querySelector('[role=status]').textContent = count + ' of ' + rows.length + ' records';
  board.querySelector('.field-empty').textContent = count ? '' : 'No matching records. Try “lock” or reset the filters.';
  button.textContent = search.value ? 'Reset filters' : example;
}
search.addEventListener('input', filter);
button.addEventListener('click', () => {
  search.value = search.value ? '' : 'retrying';
  filter();
});
filter();
</script>`;

// spec[ref vapor-pro.trial.once] spec[ref field.excludes.raw-files]
export default {
  path: '/pricing',
  title: 'Pricing',
  description: 'Run Vapor and Field locally for free. Compare monthly and yearly plans for Hosted Field, or ask about team support and commercial licenses.',
  full: true,
  get styles() { return styles + offerStyles; },
  get body() {
    return `<div class="page">
<section class="field-grid" id="hosted-field" aria-labelledby="field-title">
<div>
<div class="field-label">Hosted Field pricing</div>
<h1 id="field-title">Find a decision on another computer</h1>
<p class="field-lead">Save selected decisions and notes from your local <a href="/field">Field</a> board. Search your private copy in a browser, even when your work computer is off.</p>
<template id="field-plan"><a><span></span><span><strong></strong> <small></small></span></a></template>
<p id="field-price" aria-live="polite"><a href="/account"><span>Review plans in Account</span> <small>See monthly and yearly prices</small></a></p>
<div class="field-meta"><a href="/account">Open your boards</a><span>Prices in USD <strong id="field-saving"></strong></span></div>
<p class="field-terms">Sign in to review your plan. Eligible first subscriptions include a 30-day trial with a card. Stripe shows when you’ll pay. Vapor Pro renews automatically. Cancel in Account before your next charge.</p>
${prices}
</div>
${sample}
</section>
<div class="field-grid field-help">
<section>
<h2>What Hosted Field saves</h2>
<p>Vapor Pro includes 10 private boards, each with up to 200 records and 256 KiB. Choose records from a local export and update each copy by hand. Field leaves your project files on your computer.</p>
<p>Vapor can read <a href="/privacy#hosted-field">the records you save</a>. Your copies stay in your account after your plan ends. You can download or delete them.</p>
</section>
<section>
<h2>Use Vapor locally for free</h2>
<p><a href="/#install">Install Vapor</a> or <a href="/field#try">try the sample in Field</a> without an account or a payment card. Your agents’ subscriptions cost extra.</p>
<p>For a one-time transfer, <a href="/docs/field#transfer">export the board</a> and move the private file yourself. You can restore it without a plan.</p>
</section>
</div>
</div>
<div class="page prose">
<h2 id="license">What the license allows</h2>
<p>Vapor is <a href="${REPO}">source-available</a>. The license, <a href="${REPO}/blob/main/LICENSE">FSL-1.1-MIT</a>, lets you use, change, and share Vapor for any purpose except a competing one. Competing means offering Vapor to others in a commercial product or service that replaces it, replaces another product its makers build with it, or does much the same thing.</p>
<p>Two years after a release is published, you can also use that release under the MIT license.</p>
<h2 id="contact">Enterprise and commercial licenses</h2>
<p>Enterprise is help with setup and support for a team. A commercial license covers uses that the free license doesn’t. Ask for one if you want to embed or host Vapor for your own customers.</p>
${part('', BLANK)}
${script}</div>`;
  },
};
