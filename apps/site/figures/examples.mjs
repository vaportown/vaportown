// One fixture supplies the static hero example and the downloadable Markdown.
import { fieldSample } from './field-sample.mjs';
import { grid } from "./grid.mjs";
import { escape } from '../layout.mjs';

const file = 'src/upload.rs';
const work = { id: 2, kind: 'Work', who: 'ada', text: 'Test the delay.', when: '10:31', detail: 'until 11:31' };
const note = { id: 3, kind: 'Note', who: 'ben', text: 'The previous attempt holds the lock.', when: '10:32' };
const choice = { id: 4, kind: 'Decision', who: 'ada', text: 'Wait for the lock before retrying.', when: '10:35', detail: 'replaces #1' };

function field(entries) {
  const command = `vapor-field find --file ${file}`;
  const rows = entries.map(({ id, kind, who, text, when, detail }) => {
    const by = `${when} · local:${who}${detail ? ' · ' + detail : ''}`;
    return {
      html: `<li><div class="record"><span>#${id}</span> ${kind}</div><div><p>${text}</p><small>${by}</small></div></li>`,
      line: `- #${id} ${kind} (${by}). ${text}`,
    };
  });
  return {
    html: `<ul class="records">${rows.map(r => r.html).join('')}</ul><div class="sample-cmd"><code>${escape(command)}</code></div>`,
    text: `${rows.map(r => r.line).join('\n')}\n\n\x60\x60\x60sh\n${command}\n\x60\x60\x60`,
  };
}

// Vapor Trail 0.6.17, bundled models.dev/2026-12-13/standard-text-v1.
// An unpriced call changes coverage without changing the priced total.
function receipt() {
  const coverage = '1 of 2 calls priced';
  const note = 'Only the first call has a known price.';
  const rows = [
    ['1,000 input tokens', '0.30'],
    ['100 output tokens', '0.15'],
    ['Second model', 'Unpriced'],
  ];
  const largest = Math.max(...rows.map(([, value]) => Number(value) || 0));
  const bars = rows.map(([what, value]) => {
    const width = largest && Number.isFinite(Number(value)) ? ` style="--share:${100 * Number(value) / largest}%"` : '';
    return `<div${width}><dt>${what}</dt><dd>${value}</dd></div>`;
  });
  return {
    html: `<div class="receipt"><div class="total">0.45 fuel</div> <div>${coverage}</div>
<dl>${bars.join('')}</dl><p>${note}</p></div>`,
    text: `0.45 fuel · ${coverage}\n\n${rows.map(([what, value]) => `- ${what}: ${value}`).join('\n')}\n\n${note}`,
  };
}

const examples = {
  grid,
  field: {
    label: 'Sample board',
    title: file,
    sample: field([work, choice, note]),
  },
  trail: {
    label: 'Sample exchange',
    title: 'claude-sonnet-4-6',
    sample: receipt(),
  },
};

export function examplePage(page, markdown, parse) {
  const { label, title, sample } = examples[page.example];
  const at = markdown.indexOf('\n## ');
  if (at < 0) throw new Error(`${page.path} needs a section after the example`);
  const lead = markdown.slice(0, at);
  const rest = markdown.slice(at);
  const figure = `<figure class="example" aria-label="${escape(`${label} for ${title}`)}">
<figcaption class="example-title"><span>${escape(label)}</span><code>${escape(title)}</code></figcaption>
<div class="sample">${sample.html}</div>
</figure>`;
  const isField = page.example === 'field';
  const intro = `<div class="page"><section class="demo showcase">
<div class="prose">${parse(lead)}</div>${isField ? fieldSample() : figure}
</section></div>`;
  const example = `## Example for ${title}\n\n${sample.text}`;
  const slot = '<!-- local-example -->';
  return {
    styles: styles + (examples[page.example].styles ?? ''), intro,
    body: isField ? parse(rest).replace(slot, figure) : parse(rest),
    markdown: isField ? markdown.replace(slot, example) : `${lead}\n${example}\n${rest}`,
  };
}

const styles = `
.demo { margin-bottom: clamp(28px, 4cqi, 60px); padding-top: clamp(30px, 5cqi, 68px); align-items: center; }
.demo .prose { width: 100%; padding: 0; }
.demo h1 { font-size: clamp(43px, 5.4cqi, 68px); line-height: 1.06; letter-spacing: -.065em; margin-bottom: 18px; }
.demo h1 + p { font-size: 21px; line-height: 1.45; color: var(--ink); max-width: 36ch; }
.demo p:nth-of-type(2) { margin: 24px 0 0; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 18px; font: 15px var(--mono); }
.demo p:nth-of-type(2) a { display: inline-flex; align-items: center; min-height: 44px; }
.demo p:nth-of-type(2) a:first-child { background: var(--ink); color: var(--paper); padding: 10px 18px; border-radius: 24px; text-decoration: none; }
.demo p:nth-of-type(2) a:first-child:hover { background: var(--soft); }
.demo p:nth-of-type(3) { margin: 16px 0 0; font-size: 15px; }
.manual .intro:empty { padding: 0; }
.example-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; color: var(--soft); padding: 14px 20px; font: 14px/1.5 var(--mono); border-bottom: 1px solid var(--line); }
.example-title code { color: var(--ink); font: 700 14px var(--mono); }
.sample { min-width: 0; }
.records { padding: 6px 20px; margin: 0; list-style: none; }
.records li { position: relative; display: grid; grid-template-columns: 105px minmax(0, 1fr); gap: 8px; align-items: baseline; padding: 16px 0 16px 26px; }
.records li::before { content: ''; position: absolute; top: 22px; left: 1px; width: 10px; height: 10px; border: 2px solid var(--soft); border-radius: 2px; }
.records li:last-child::before { border-radius: 50%; }
.records li:not(:last-child)::after { content: ''; position: absolute; top: 42px; bottom: -16px; left: 7px; width: 2px; background: var(--line); }
.records li:nth-child(2)::before { background: var(--mark); border-color: var(--mark); transform: rotate(45deg) scale(.85); }
.records .record, .records small { color: var(--soft); font: 13px/1.4 var(--mono); }
.record span, .records li:nth-child(2) p { color: var(--ink); font-weight: 700; }
.records p { font-size: 17px; line-height: 1.4; }
.records small { display: block; margin-top: 4px; }
.sample-cmd { padding: 14px 20px; border-top: 1px solid var(--line); border-radius: 0 0 16px 16px; font: 14px/1.5 var(--mono); background: #201e1c; color: #fbfaf7; }
.sample-cmd code { color: inherit; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.sample-cmd code::before { content: '$ ' / ''; color: #ff966e; }
.receipt { padding: 20px; color: var(--soft); }
.total { font: clamp(38px, 5cqi, 58px)/1.25 var(--mono); letter-spacing: -.055em; color: var(--ink); }
.receipt dl { margin: 18px 0 12px; }
.receipt dl div { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 8px; padding-block: 9px; }
.receipt dl div:last-child { border-top: 1px dashed var(--line); margin-top: 10px; }
.receipt dd { font: 16px var(--mono); color: var(--ink); margin: 0; }
.receipt dl div[style]::after { width: var(--share); content: ''; grid-column: 1/-1; height: 12px; border-radius: 2px; background: var(--mark); }
.receipt dl div:nth-child(2)::after { background: var(--ink); }
@container (max-width: 930px) {
  .demo p, .demo h1 + p { max-width: none; }
  .demo p:nth-of-type(2) { margin-top: 16px; }
  .demo h1 { margin-bottom: 12px; }
}
@container (max-width: 490px) {
  .demo h1 { font-size: clamp(34px, 10cqi, 44px); }
  .demo h1 + p { font-size: 18px; margin-bottom: 0; }
  .demo p:nth-of-type(2) { font-size: 14px; gap: 4px 12px; }
  .demo p:nth-of-type(2) a:first-child { padding-inline: 14px; }
  .records { padding: 4px 14px; }
  .records li { grid-template-columns: minmax(0, 1fr); gap: 3px; padding-block: 12px; }
  .records li::before { top: 14px; }
  .records li:not(:last-child)::after { top: 34px; bottom: -8px; }
  .records small { font-size: 12px; }
  .example-title, .receipt { padding: 12px 14px; }
  .sample-cmd { padding: 12px 14px; }
}
`;
