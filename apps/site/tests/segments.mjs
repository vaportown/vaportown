// The whole label must stay readable, even if the browser sizes a native radio
// like a form field. Measure the paint behind the text, including its last line.
import assert from 'node:assert/strict';
import sharp from 'sharp';

// WCAG relative luminance with the contrast formula's 0.05 offset.
function light([r, g, b]) {
  const linear = n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  return 0.05 + 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
}

export async function checkSelection(group) {
  const selected = group.locator('label:has(:checked)');
  await selected.evaluate(() => document.fonts.ready);
  const { name, ink, area } = await selected.evaluate(label => {
    const target = label.getBoundingClientRect();
    const text = new Range();
    text.selectNodeContents(label);
    text.setStartAfter(label.querySelector('input'));
    const rect = text.getBoundingClientRect();
    const left = Math.ceil(rect.left - target.left), top = Math.ceil(rect.top - target.top);
    return {
      name: label.textContent.trim(),
      ink: getComputedStyle(label).color.match(/\d+/g).map(Number),
      area: { left, top, width: Math.floor(rect.right - target.left) - left, height: Math.floor(rect.bottom - target.top) - top },
    };
  });
  // Hide the glyphs without changing the measured line or the selected background.
  const blank = 'label { -webkit-text-fill-color: transparent !important; }';
  for (const constraint of ['', 'input[type=radio] { width: 16px !important; height: 16px !important; }']) {
    const shot = await selected.screenshot({ scale: 'css', animations: 'disabled', style: blank + constraint });
    const pixels = await sharp(shot).extract(area).removeAlpha().raw().toBuffer();
    const front = light(ink);
    let least = Infinity;
    for (let i = 0; i < pixels.length; i += 3) {
      const back = light(pixels.subarray(i, i + 3));
      least = Math.min(least, Math.max(front, back) / Math.min(front, back));
    }
    assert.ok(least >= 4.5, `${name} has ${least.toFixed(2)} to 1 contrast under part of its label (${constraint ? '16px' : 'native'} radio).`);
  }
}
