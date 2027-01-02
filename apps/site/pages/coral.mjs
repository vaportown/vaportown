import { readFile } from 'node:fs/promises';
import { description, icon } from '@vaportown/coral/studio/template';
import { base, prints, version } from '../coral/prints.mjs';
import { escape, SITE } from '../layout.mjs';

const source = 'https://github.com/vaportown/coral';
const edition = source + '/tree/v' + version;
const title = 'Coral, a neural pattern studio';
const headline = 'Design repeating patterns, borders, lettering, and 3D textures in your browser.';
const choices = prints.map(({ name, token }, i) => `
  <label>
    <input type="radio" name="sample" value="${token}" id="cover-${i}"${i === 0 ? ' checked' : ''}>
    <span class="sample-ink"></span><span>${escape(name)}</span>
  </label>`).join('');
const faces = prints.map(({ word }, i) => `<svg class="letter-${i}" aria-hidden="true" viewBox="0 0 ${word.width} ${word.height}">
  <path fill="currentColor" fill-rule="evenodd" d="${word.d}"/></svg>`).join('');
const inks = prints.map(({ path }, i) => `
  #cover-${i} + .sample-ink, #cover:has(#cover-${i}:checked) { --print: url(${path}); }
  #cover:has(#cover-${i}:checked) .letter-${i} { display: block; }`).join('');
const open = (label, view = 0) => `<a href="#studio" data-open-coral="${view}">${label} ${icon('arrow')}</a>`;
const action = open('Open studio');

const body = `<div class="page" id="cover">
  <div class="jacket">
    <div class="bookplate">
      <p>A neural pattern studio</p>
      <h1><span class="unseen">Coral</span>${faces}</h1>
      <p>${headline}</p>
      ${action}
      <noscript><p>Enable JavaScript to edit a pattern. You can browse the prints below without it.</p></noscript>
    </div>
  </div>
  <fieldset class="samples">
    <legend>Choose a print</legend>
    <div>${choices}</div>
  </fieldset>
  <div class="colophon">
    <p>Each print shapes its own letters. Select a swatch to change both.</p>
    <p><a href="${edition}/docs/design.md">Design guide</a> · <a href="${edition}">Source on GitHub</a></p>
  </div>
  <div class="uses">
    <section><h2>Print a border</h2>
      <p>Try “gold vines on indigo”. Choose one of seven ways to repeat a strip, then export the border as CSS or edit the paths in SVG.</p>
      ${open('Make a border', 1)}
    </section>
    <section><h2>Draw a typeface</h2>
      <p>Set a title in the Coral face. The lines in the pattern bend each stroke. Save the letters as a TrueType font or fill them with a moving print.</p>
      ${open('Set a title', 2)}
    </section>
    <section><h2>Wrap a surface</h2>
      <p>Turn the print on a vase or drape it over cloth. Use the texture maps in your own scene, dress a character on <a data-scene-site href="https://npc.ing/#coral=${prints[0].token}">npc.ing</a>, or fly a plane on <a data-scene-site href="https://the.rip/#coral=${prints[0].token}">the.rip</a>.</p>
      ${open('Try a material', 4)}
    </section>
  </div>
  <section class="imprint">
    <h2>Inside Coral</h2>
    <p>Start with one of 16 motifs or import an image. Drag across the map to mix four patterns. Pick a symmetry, adjust the inks, and play a loop. The model runs on your device. Your prompts and images stay there.</p>
    <p>Inspired by Sarah Constantin’s <a href="https://sarahconstantin.substack.com/p/a-new-grammar-of-ornament">A New “Grammar of Ornament”</a>. Read <a href="${edition}/docs/model.md">how the model works</a> or <a href="${source}/releases/tag/v${version}">download Coral ${version}</a>.</p>
  </section>
</div>
<div id="studio" data-root="${base}" hidden>
  <p class="page start-print" role="status"></p>
  <div id="coral-app"></div>
</div>`;

const markdown = `# ${title}

${headline} [Open the studio](/coral#studio).

Try “gold vines on indigo” or start with a print. Drag the marker between four motifs on the latent map. The neural model and prompt index run on this device. Imported images stay out of shared links.

${prints.map(({name,token}) => '- [' + name + '](/coral#coral=' + token + ')').join('\n')}

## Use a pattern

- Choose Pattern for a repeating background, Border for a strip, or Motif for a single mark. Export SVG, PNG, or CSS.
- Choose Type to make a display face. Use Poster for a cover. Play a loop and export an animated PNG.
- Choose 3D for a vase, sphere, or cloth. Open the same pattern on [npc.ing](https://npc.ing/#coral=${prints[0].token}) or [the.rip](https://the.rip/#coral=${prints[0].token}), or export a GLB or texture set.

Read the [design guide](${edition}/docs/design.md), [material API](${edition}/docs/materials.md), and [model notes](${edition}/docs/model.md). [Download Coral ${version}](${source}/releases/tag/v${version}) under the [MIT license](${source}/blob/v${version}/LICENSE).

Inspired by Sarah Constantin’s [A New “Grammar of Ornament”](https://sarahconstantin.substack.com/p/a-new-grammar-of-ornament).`;

export default {
  path: '/coral', title, description, full: true, script: '/coral.js',
  styles: await readFile(new URL('../coral/cover.css', import.meta.url), 'utf8') + inks,
  body, markdown, image: '/og/coral.jpg', imageAlt: 'The word Coral in a frame of green and red anemones.',
  releaseLicense: source + '/blob/v' + version + '/LICENSE',
  facts: [{
    '@type': 'WebApplication', name: 'Coral', url: SITE + '/coral', description,
    applicationCategory: 'DesignApplication', operatingSystem: 'Web', softwareVersion: version,
    isAccessibleForFree: true, sameAs: source, license: source + '/blob/v' + version + '/LICENSE',
  }],
};
