// Pricing and the contact form. Owner: the lane `pricing`.
//
// The Worker answers the form with a page from `answer` (apps/web/src/server/contact.ts), so the page and
// the server share one form, one set of limits, and one set of choices.
import { escape, layout, REPO } from '../layout.mjs';

/** The longest value of each field, counted as browsers count `maxlength`. */
export const LIMITS = { name: 100, email: 254, company: 100, message: 5000 };
/** What someone can ask for: the value that the form sends, and the words beside it. */
export const NEEDS = { team: 'Help for a team', license: 'A question about the license' };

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

// spec[impl identity.free.no-sales]
export default {
  path: '/pricing',
  title: 'Pricing',
  description: 'Vapor is free to use. See what your model provider may charge for, how to move Field decisions, and which license covers Vapor.',
  styles,
  get body() {
    return `<h1>Vapor is free to use</h1>
<p><a href="/docs#install">Install Vapor</a> and start a session with your coding client. You can work on one computer without a vapor.town account.</p>
<p>Your model provider may charge for a subscription or API usage. You can also use OpenCode with a local model.</p>
<h2>Keep decisions in your project</h2>
<p><a href="/field">Vapor Field</a> stores decisions and notes on your computer. <a href="/docs/field#transfer">Move a copy</a> to another computer with a private file.</p>
<p>If you saved boards on vapor.town, sign in to <a href="/account">recover or delete them</a>. You can also review previous invoices and cancel a subscription there.</p>
<h2 id="license">What the license allows</h2>
<p>The MIT license covers the source code for the <a href="${REPO}/blob/main/LICENSE">Vapor CLI</a>, <a href="https://github.com/vaportown/vapor-mac/blob/main/LICENSE">Mac and iPhone apps</a>, and <a href="https://github.com/vaportown/vaportown/blob/main/LICENSE">website and relay</a>.</p>
<p>You can embed, host, or sell the code. Keep the copyright and permission notices in all copies or substantial portions of the code.</p>
<p>For an older release or bundled component, check the license that came with it.</p>
<h2 id="contact">Team support and license questions</h2>
${part('', BLANK)}
${script}`;
  },
};
