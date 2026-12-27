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
.field-actions { display: flex; flex-wrap: wrap; gap: 0 24px; }
.field-actions a { display: flex; align-items: center; min-height: 44px; }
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

// spec[impl vapor-pro.price.from-billing]
// Keep the sign-in link usable if prices are slow or the browser has scripting off.
const prices = `<script>
fetch('/api/billing/plans', {credentials: 'omit'}).then(response => response.json()).then(({plans}) => {
  const amounts = plans.filter(p => p.currency === 'usd' && Number.isSafeInteger(p.amountCents) &&
    p.amountCents > 0 && ['month', 'year'].includes(p.interval)).map(p => {
      const amount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD',
        minimumFractionDigits: p.amountCents % 100 ? 2 : 0 }).format(p.amountCents / 100);
      return amount + ' per ' + p.interval;
    });
  if (amounts.length) document.getElementById('field-price').textContent = amounts.join(' or ') + ' in USD';
}).catch(() => {});
</script>`;

export default {
  path: '/pricing',
  title: 'Pricing',
  description: 'Run Vapor and Field locally for free. Compare monthly and yearly plans for Hosted Field, or ask about team support and commercial licenses.',
  styles,
  body: `<h1>Use Vapor locally for free</h1>
<p>Vapor is <a href="${REPO}">source-available</a>, and you can <a href="/#install">install it</a> without a sign-up or a payment card. The subscriptions that your agents use cost extra.</p>
<h2 id="hosted-field">Hosted Field with Vapor Pro</h2>
<p>Leave your work computer off and look up a project decision from another computer. Choose the <a href="/field">Field</a> decisions and notes to save, search them in your account, or download a copy for another project.</p>
<p><strong id="field-price">See monthly and yearly prices in your account.</strong></p>
<p>Save up to 10 private boards with 200 records and 256 KiB per board. You choose when to update each copy. Your local boards stay on your computer.</p>
<p class="field-actions"><a href="/account">Choose a plan or open your boards</a><a href="/docs/field#transfer">How to move a board</a></p>
<p>Stripe shows when you’ll pay. An eligible first subscription includes a 30-day trial with a card. Cancel in Account before the next charge. When your plan ends, you can download or delete saved copies.</p>
${prices}
<h2 id="license">What the license allows</h2>
<p>The license, <a href="${REPO}/blob/main/LICENSE">FSL-1.1-MIT</a>, lets you use, change, and share Vapor for any purpose except a competing one. Competing means offering Vapor to others in a commercial product or service that replaces it, replaces another product its makers build with it, or does much the same thing.</p>
<p>Two years after a release is published, you can also use that release under the MIT license.</p>
<h2 id="contact">Enterprise and commercial licenses</h2>
<p>Enterprise is help with setup and support for a team. A commercial license covers uses that the free license doesn’t. Ask for one if you want to embed or host Vapor for your own customers.</p>
${part('', BLANK)}
${script}`,
};
