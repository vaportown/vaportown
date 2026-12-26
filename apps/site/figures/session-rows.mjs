// [screen.widths] [screen.guard] Sample s2 at 60 by 30 in vapor layout preview checks and pull.
const title = 'Add rate limits to the public API';
const choices = [['Default', 'Opus'], ['PR checks', '2/7'], ['PR number', '#418']];
const row = (label, value) => '<div class="example-row" data-session="s2"><span>' + label + '</span><span>' + title + '</span><b>' + value + '</b></div>';

export const preview = `<section class="row-example" id="session-rows" aria-labelledby="row-heading">
<div class="caption">
<h2 id="row-heading">Preview GitHub checks beside a session</h2>
<p>In the Vapor source build, press Ctrl+O to see what fits. Vapor compares both layouts and blocks a change if a key, tap, or answer would do something different.</p>
<p><a href="/docs/session-layout">Compare layouts on your screen</a></p>
</div>
<div class="example">
<h3>Sample session · 60 columns</h3>
<p>Two of seven checks have passed on pull request #418. The count can replace the model. In the list, Enter opens the same session either way.</p>
<form aria-label="Try a layout on the sample session" autocomplete="off">
<fieldset><legend class="unseen">Session detail</legend>
${choices.map(([label, value], i) => `<label><input type="radio" name="detail" value="${value}"${i === 1 ? ' checked' : ''}>${label}</label>`).join('')}
</fieldset>
<div class="rows">
${row('In use', choices[0][1])}${row('Preview', choices[1][1])}
</div>
<div class="choose"><button type="submit">Apply to sample</button><button type="button" name="cancel">Cancel</button><button type="reset">Reset</button></div>
<output aria-live="polite">Both titles point to session s2.</output>
</form>
</div>
</section>
<script type="module" src="/session-rows.js"></script>`;

export const exampleStyles = `
.row-example { display: grid; grid-template-columns: 1fr 1.8fr; gap: 5%; align-items: center; margin-top: 72px; padding-top: 36px; border-top: 1px solid var(--line); }
.example { min-width: 0; }
.example p, .example output { color: var(--soft); font-size: 15px; }
.example p { margin: 6px 0 16px; max-width: 62ch; }
.example fieldset, .example .choose { display: none; flex-wrap: wrap; gap: 0 16px; border: 0; padding: 0; margin: 0; }
.example .ready :is(fieldset, .choose) { display: flex; }
.example label, .example button { cursor: pointer; min-height: 44px; font: 15px var(--sans); display: inline-flex; align-items: center; gap: 7px; }
.example input { accent-color: var(--ink); margin: 0; width: 16px; height: 16px; }
.example .rows { margin: 8px 0 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--field); }
.example-row { display: grid; grid-template-columns: 8ch 1fr 5ch; gap: 10px; align-items: center; padding: 16px; font: 15px/1.5 var(--mono); }
.example-row + .example-row { border-top: 1px solid var(--line); }
.example-row span:first-child { color: var(--soft); }
.example-row b { text-align: right; }
.example-row + .example-row b { color: var(--mark); }
.example button { color: var(--ink); background: none; border: none; padding: 0 4px; text-decoration: underline; text-underline-offset: 3px; }
.example button.inspect { font: inherit; text-align: left; text-decoration-style: dotted; padding: 0; }
.example button[type=submit] { padding: 0 14px; background: var(--ink); color: var(--paper); border-radius: 8px; text-decoration: none; }
.example button:disabled { color: var(--soft); background: var(--field); cursor: default; }
.example output { display: block; margin-top: 8px; }
@container (max-width: 890px) {
  .row-example { grid-template-columns: 1fr; gap: 32px; }
}
@container (max-width: 520px) {
  .example-row { grid-template-columns: 1fr 5ch; gap: 4px; font-size: 14px; }
  .example-row span:first-child { grid-column: 1/-1; }
  .example .choose { gap: 4px; }
  .example button[type=submit] { padding: 0 9px; }
}
`;
