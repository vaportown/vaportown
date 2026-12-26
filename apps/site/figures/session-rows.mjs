// [screen.widths] [screen.guard] Session s2 in vapor layout preview checks.
// These are terminal sample sizes. Resizing the browser must not change the sample.
const sizes = [
  [60, '2/7', 'The count replaces Opus.'],
  [80, '2/7', 'The count fits beside Opus high.', 'Opus high'],
  [92, '', 'Opening session details leaves too little room for the count.'],
  [144, '2/7', 'The count fits in a gap. This row already omits the model.'],
];

export const preview = `<fieldset class="row-example" id="session-rows">
<legend>What fits beside the session title?</legend>
<div class="widths">
${sizes.map(([size], i) => `<label><input type="radio" name="columns" value="${size}"${i === 0 ? ' checked' : ''}>${size}<span class="unseen"> columns</span></label>`).join('')}
<span>columns</span>
<label><input type="checkbox" name="keep">Keep model</label>
</div>
<div class="sample-row" aria-live="polite" aria-atomic="true">
<div>Add rate limits to the public API
${sizes.map(([size, count, , model]) => `<span class="size-${size}">${count ? `<b>${count}</b>` : ''}${model || ''}</span>`).join('')}
<span class="kept">Opus</span>
</div>
${sizes.map(([size, , summary]) => `<p class="size-${size}">${summary}</p>`).join('')}
<p class="kept">Opus stays. There’s no space left for the count.</p>
</div>
</fieldset>`;

export const exampleStyles = `
.row-example { min-width: 0; margin: 28px 0; padding: 0; border: 0; }
.row-example legend { font-weight: 700; padding: 0; }
.widths, .widths label { display: flex; gap: 0 12px; align-items: center; font-size: 15px; }
.widths { flex-wrap: wrap; margin-block: 4px 10px; }
.widths label { cursor: pointer; min-height: 44px; gap: 6px; }
.widths label:last-child { margin-left: auto; }
.widths input { cursor: pointer; margin: 0; accent-color: var(--ink); width: 16px; height: 16px; }
.sample-row div { display: flex; gap: 10px; align-items: center; padding: 16px; font: 15px/1.5 var(--mono); background: var(--field); border-radius: 10px; border: 1px solid var(--line); }
.sample-row div span { margin-left: auto; align-items: center; gap: 12px; flex-shrink: 0; }
.sample-row b { color: var(--mark); }
.sample-row :is(span, p) { display: none; }
.sample-row p { margin: 8px 0 0; font-size: 15px; }
${sizes.map(([size]) => `.row-example:has([value="${size}"]:checked) .size-${size}`).join(',')} { display: flex; }
.row-example:has([value="60"]:checked):has([name=keep]:checked) .size-60 { display: none; }
.row-example:has([value="60"]:checked):has([name=keep]:checked) .kept { display: flex; }
@media (max-width: 600px) {
  .widths label:last-child { width: 100%; }
  .sample-row div { flex-wrap: wrap; font-size: 14px; }
}
`;
