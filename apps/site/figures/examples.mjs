// One fixture supplies the illustration and the downloadable text. Native
// radio buttons let keyboard and script-free readers change the example.
import { code } from '../code.mjs';
import { escape } from '../layout.mjs';

const file = 'src/upload.rs';
const old = { id: 1, kind: 'Decision', who: 'ada', text: 'Retry immediately.', when: '10:30' };
const work = { id: 2, kind: 'Work', who: 'ada', text: 'Test the delay.', when: '10:31', detail: 'until 11:31' };
const note = { id: 3, kind: 'Note', who: 'ben', text: 'The previous attempt holds the lock.', when: '10:32' };
const choice = { id: 4, kind: 'Decision', who: 'ada', text: 'Wait for the lock before retrying.', when: '10:35', detail: 'replaces #1' };

function field(name, entries, option = '') {
  const command = `vapor-field find --file ${file}${option}`;
  const rows = entries.map(({ id, kind, who, text, when, detail }) => {
    const by = `${when} · local:${who}${detail ? ' · ' + detail : ''}`;
    return {
      html: `<li><div class="record"><span>#${id}</span> ${kind}</div><div><p>${text}</p><small>${by}</small></div></li>`,
      line: `- #${id} ${kind} (${by}). ${text}`,
    };
  });
  return {
    name,
    html: `<ul class="records">${rows.map(r => r.html).join('')}</ul>${code(command)}`,
    text: `${rows.map(r => r.line).join('\n')}\n\n\x60\x60\x60sh\n${command}\n\x60\x60\x60`,
  };
}

// Vapor Trail 0.6.17, bundled models.dev/2026-12-13/standard-text-v1.
// An unpriced call changes coverage without changing the priced total.
function receipt(extra) {
  const count = extra ? 2 : 1;
  const coverage = `1 of ${count} ${extra ? 'calls' : 'call'} priced`;
  const note = extra ? 'The second model has no rate. Its use is missing from the total.' : 'The only call has a rate. The total covers the whole example.';
  const rows = [['1,000 input tokens', '0.30'], ['100 output tokens', '0.15']];
  if (extra) rows.push(['Second model', 'Unpriced']);
  return {
    name: extra ? 'Two calls' : 'One call',
    html: `<div class="receipt"><div class="total">0.45 fuel</div> <div>${coverage}</div>
<dl>${rows.map(([what, value]) => `<div><dt>${what}</dt><dd>${value}</dd></div>`).join('')}</dl><p>${note}</p></div>`,
    text: `0.45 fuel · ${coverage}\n\n${rows.map(([what, value]) => `- ${what}: ${value}`).join('\n')}\n\n${note}`,
  };
}

const examples = {
  field: {
    title: file,
    question: 'Which records apply to the file?',
    options: [
      field('Current', [work, choice, note]),
      field('Before', [work, old], ' --until 2026-12-26T10:32:00Z'),
      field('History', [choice, note, work, { ...old, detail: 'ended 10:35' }], ' --history'),
    ],
  },
  trail: {
    title: 'claude-sonnet-4-6',
    question: 'How many calls did Trail price?',
    options: [receipt(false), receipt(true)],
  },
};

export function examplePage(page, markdown, parse) {
  const {title, question, options} = examples[page.example];
  const at = markdown.indexOf('\n## ');
  if (at < 0) throw new Error(`${page.path} needs a section after the example`);
  const lead = markdown.slice(0, at);
  const rest = markdown.slice(at);
  const states = options.map(({ name, html }, i) => `
<input class="unseen" type="radio" name="sample" id="view-${i}"${i ? '' : ' checked'}>
<label for="view-${i}" style="grid-column:${i+1}">${escape(name)}</label>
<div class="sample">${html}</div>`);
  const figure = `<fieldset class="example">
<legend class="unseen">${escape(question)}</legend>
<div class="example-title"><span>Example</span><code>${escape(title)}</code></div>
<div class="switch" style="--choices:${states.length}">${states.join('')}</div>
</fieldset>`;
  const intro = `<div class="page"><section class="demo">
<div class="prose">${parse(lead)}</div>${figure}
</section></div>`;
  const readings = options.map(o => `### ${o.name}\n\n${o.text}`).join('\n\n');
  return { styles, intro, body: parse(rest), markdown: `${lead}\n## Example for ${title}\n\n${readings}\n${rest}` };
}

const styles = `
.demo { max-width: 1120px; margin: 0 auto; padding-top: clamp(32px, 6cqi, 80px); display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: clamp(40px, 6cqi, 92px); align-items: start; }
.demo .prose { width: 100%; padding: 12px 0 0; }
.demo h1 { font-size: clamp(38px, 4.7cqi, 62px); letter-spacing: -.055em; }
.demo h1 + p { font-size: 21px; line-height: 1.5; color: var(--ink); max-width: 36ch; }
.demo p { max-width: 44ch; text-wrap: pretty; }
.demo p:last-child { margin: 22px 0 0; }
.demo p:last-child a { display: inline-block; margin: 0 18px 0 0; padding: 9px 0; }
.manual .intro:empty { padding: 0; }
.demo { margin-bottom: 30px; }
.example { min-width: 0; margin: 0; padding: 0; border: 1px solid var(--line); background: var(--field); border-radius: 12px; }
.example-title { display: flex; align-items: center; justify-content: space-between; color: var(--soft); padding: 16px 22px; font-size: 14px; }
.example-title code { color: var(--ink); font-size: 14px; }
.switch { display: grid; grid-template-columns: repeat(var(--choices), minmax(0, 1fr)); }
.switch label { grid-row: 1; display: grid; place-items: center; min-height: 46px; cursor: pointer; color: var(--soft); font-size: 15px; border-block: 1px solid var(--line); }
.switch label:hover, .switch input:focus-visible + label, .switch input:checked + label { color: var(--ink); background: var(--paper); }
.switch input:checked + label { box-shadow: inset 0 -2px var(--mark); }
.switch input:focus-visible + label { outline: 2px solid var(--ink); outline-offset: -4px; }
.sample { display: none; grid-column: 1 / -1; min-width: 0; }
.switch input:checked + label + .sample { display: block; }
.records { padding: 4px 22px; margin: 0; list-style: none; }
.records li { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 8px; align-items: baseline; padding-block: 14px; }
.records li + li { border-top: 1px solid var(--line); }
.records .record, .records small { color: var(--soft); font: 13px/1.4 var(--mono); }
.record span { color: var(--ink); }
.records p { line-height: 1.4; }
.records small { display: block; margin-top: 4px; }
.sample pre { align-items: center; padding: 10px 22px; min-height: 64px; border: 0; border-top: 1px solid var(--line); border-radius: 0 0 12px 12px; }
.sample pre code { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }
.sample pre code::before { content: '$ ' / ''; color: var(--mark); }
.sample pre button { min-height: 44px; }
.receipt { padding: 22px; color: var(--soft); }
.total { font: 34px/1.25 var(--mono); letter-spacing: -.05em; color: var(--ink); }
.receipt dl { margin: 18px 0; }
.receipt dl div { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.receipt dd { font: 15px var(--mono); color: var(--ink); margin: 0; }
@container (max-width: 930px) {
  .demo { max-width: 680px; grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .demo .prose { padding: 0; }
  .demo p, .demo h1 + p { max-width: none; }
  .demo p:last-child { margin-top: 6px; }
}
@container (max-width: 490px) {
  .demo h1 + p { font-size: 18px; }
  .demo { gap: 14px; }
  .records { padding: 4px 16px; }
  .records li { grid-template-columns: 1fr; gap: 4px; }
  .records small { font-size: 12px; }
  .example-title, .receipt { padding: 14px 16px; }
  .sample pre { padding: 12px 16px; }
}
@container (max-width: 348px) {
  .sample pre { flex-wrap: wrap; gap: 4px; }
  .sample pre code { flex-basis: 100%; }
  .sample pre button { margin-left: auto; }
}
`;
