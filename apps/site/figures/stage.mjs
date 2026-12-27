// The broad arcs cross the edges so a phone and a wide window can share the same print.
const waves = Array.from({ length: 46 }, (_, i) =>
  `<path d="M-10 ${96 + 14 * i} C265 ${-230 + 20 * i} 645 ${550 + 3 * i} 1010 ${-94 + 14 * i}" stroke-width="${(1.2 + i * .16).toFixed(2)}"/>`
).join('');
export const wavesAndSun = `
<circle cx="748" cy="155" r="196" fill="#eb6038"/>
<g fill="none" stroke="#fc956d">${waves}</g>`;

export const stage = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" preserveAspectRatio="none">${wavesAndSun}</svg>`;

export const stageStyles = `
.vapor-stage {
  background: #302320 url(/stage.svg) center / 100% 100% no-repeat;
}
`;
