// Keep the waves on link cards and at /stage.svg for cached pages.
const waves = Array.from({ length: 46 }, (_, i) =>
  `<path d="M-10 ${96 + 14 * i} C265 ${-230 + 20 * i} 645 ${550 + 3 * i} 1010 ${-94 + 14 * i}" stroke-width="${(1.2 + i * .16).toFixed(2)}"/>`
).join('');
export const wavesAndSun = `
<circle cx="748" cy="155" r="196" fill="#eb6038"/>
<g fill="none" stroke="#fc956d">${waves}</g>`;

export const stage = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" preserveAspectRatio="none">${wavesAndSun}</svg>`;

// spec[ref ui.design.site-and-app] The Mac and Rex windows follow the page theme.
// Lighten the ink under the shadows below the dark windows. Keep the print off the UI.
export const desktopStageStyles = `
.vapor-stage {
  background: url(/ink.avif) left center / cover no-repeat,
    linear-gradient(160deg, light-dark(#021023, #305780), light-dark(#001128, #6ca9ad));
  background-blend-mode: screen;
}
`;

// The Browser and blog previews have dark window frames in both themes.
export const stageStyles = `
.vapor-stage {
  background: #437f94 url(/eddy.avif) center / cover no-repeat;
  background-blend-mode: screen;
}
`;
