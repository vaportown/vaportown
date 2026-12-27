import { escape } from '../layout.mjs';
import { sampleBoard } from './field-board.mjs';

export function fieldSample() {
  const board = sampleBoard();
  const rows = board.entries.map(({ kind, text, source, topic }) =>
    `<li><strong>${kind === 'decision' ? 'Decision' : 'Note'}</strong> · <a href="${escape(source)}">${escape(topic)}</a><p>${escape(text)}</p></li>`);
  return `<div id="field-questions"></div>
<figure id="field-sample" class="hf-surface">
<figcaption>${escape(board.name)} <span>Sample board</span></figcaption>
<div class="hf-static">
<ul class="hf-list">${rows.join('')}</ul>
<a href="/field-sample.json" download="board.json">Download board</a></div>
<script type="module" src="/field-browser.js"></script>
</figure>`;
}
