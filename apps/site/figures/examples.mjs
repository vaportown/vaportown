// One fixture supplies the static hero example and the downloadable Markdown.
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
  const note = 'The second model has no rate. Its usage stays out of the total and shows in the priced call count.';
  const rows = [
    ['1,000 input tokens', '0.30'],
    ['100 output tokens', '0.15'],
    ['Second model', 'Unpriced'],
  ];
  return {
    html: `<div class="receipt"><div class="total">0.45 fuel</div> <div>${coverage}</div>
<dl>${rows.map(([what, value]) => `<div><dt>${what}</dt><dd>${value}</dd></div>`).join('')}</dl><p>${note}</p></div>`,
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
  const intro = `<div class="page"><section class="demo">
<div class="prose">${parse(lead)}</div>${figure}
</section></div>`;
  return { styles: styles + (examples[page.example].styles ?? ""), intro, body: parse(rest), markdown: `${lead}\n## Example for ${title}\n\n${sample.text}\n${rest}` };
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
.example-title { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--soft); padding: 16px 22px; font-size: 14px; border-bottom: 1px solid var(--line); }
.example-title code { color: var(--ink); font-size: 14px; }
.sample { min-width: 0; }
.records { padding: 4px 22px; margin: 0; list-style: none; }
.records li { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 8px; align-items: baseline; padding-block: 14px; }
.records li + li { border-top: 1px solid var(--line); }
.records .record, .records small { color: var(--soft); font: 13px/1.4 var(--mono); }
.record span { color: var(--ink); }
.records p { line-height: 1.4; }
.records small { display: block; margin-top: 4px; }
.sample-cmd { padding: 14px 22px; border-top: 1px solid var(--line); border-radius: 0 0 12px 12px; font: 13px/1.5 var(--mono); color: var(--ink); }
.sample-cmd code { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.sample-cmd code::before { content: '$ ' / ''; color: var(--mark); }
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
  .sample-cmd { padding: 12px 16px; }
}
`;
