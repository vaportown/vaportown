// A fictional photo editor. Each scene illustrates one decision and the note behind it.
// The illustration belongs to this page. A saved Field board contains text only.
import { escape } from '../layout.mjs';

export const topics = [
  { label: 'Crop', file: 'src/crop.ts', topic: 'crop.undo',
    decision: 'Save the crop rectangle. Keep the original pixels.',
    note: 'Undo needs the edges you cut off.' },
  { label: 'Upload', file: 'src/upload.rs', topic: 'upload.retry',
    decision: 'Wait for the lock before retrying.',
    note: 'The first upload may have finished while we waited.' },
  { label: 'Location', file: 'src/export.rs', topic: 'export.privacy',
    decision: 'Strip GPS coordinates from shared photos.',
    note: 'Keep the location in the private library.' },
];

// Use the same coordinates as photo.svg to show what each decision affects.
const panorama = `<svg viewBox="0 0 600 184" class="panorama" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
<g class="crop-marks" fill="none">
<path fill="#131918" opacity=".44" fill-rule="evenodd" d="M0 0h600v184H0zM163 18h274v148H163z"/>
<path d="M163 18h274v148H163zM254 18v148m92-148v148M163 67h274m0 50H163" stroke="white" opacity=".62"/>
<path d="M163 37V18h19m236 0h19v19m0 110v19h-19m-236 0h-19v-19" stroke="#fff" stroke-width="4"/>
</g>
<g class="photo-symbol" transform="translate(400 108)" stroke="#192727" stroke-width="4" fill="#fff0d4">
<circle r="29" stroke-width="2"/>
<path class="upload-mark" d="M0 7v-21m-10 10 10-10L10-4m-24 9v9h28V5" fill="none"/>
<path class="private-mark" d="M0 16Q-12 1-12-5a12 12 0 0 1 24 0Q12 1 0 16ZM-17-17l34 34" fill="none"/>
</g>
</svg>`;

function pair({ label, file, topic, decision, note }) {
  return [['Decision', decision], ['Note', note]].map(([kind, text]) =>
    `<li data-scene="${label}"><div><strong>${kind}</strong><code>${file}</code></div><p>${escape(text)}</p><small>${topic}</small></li>`).join('');
}

export function photoBoard() {
  return `<figure id="field-sample">
<figcaption><span>Sample board</span><strong>Photo editor</strong></figcaption>
${panorama}
<search>
<label><span class="unseen">Search sample board</span>
<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
<input id="field-search" type="search" placeholder="Search all records" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
<div class="topics" role="group" aria-label="Filter by topic">
${topics.map(({ label }) => `<button type="button" aria-pressed="false">${label}</button>`).join('')}
<button type="button" class="reset">Reset</button>
</div>
</search>
<div class="field-matches">
<span class="unseen" role="status"></span>
<ul aria-label="Decisions and notes">${topics.map(pair).join('')}</ul>
<p class="field-empty"></p>
</div>
<a class="field-return" href="#hosted-field">Review plans</a>
</figure>`;
}
