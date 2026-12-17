// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import faces from "../music/musicbox/type.json" with { type: "json" };

// spec[ref ui.design.site-and-app]
// Use the site's paper, ink, and orange. The OpenMono atlas keeps the type
// identical on build hosts with different installed fonts.
const paper = "#f3f2ee", ink = "#171614", orange = "#aa3910";
const [regular, bold] = faces;
const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

const fill = (d, color = ink) => `<path d="${d}" fill="${color}"/>`;
const line = (d, width = 10, color = ink) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const dot = (x, y, r, color = ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const label = (value, x, y, size = 28) => ({ value, x, y, size });
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");
const page = (x, y, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">
  <path d="M0 0H120L176 56V222H0Z" fill="${paper}" stroke="${ink}" stroke-width="10"/>
  ${fill("M120 0V56H176")}${line("M25 92H150 M25 125H150 M25 158H108", 11)}</g>`;
const key = (x, y, color) => `<g transform="translate(${x} ${y})">
  ${dot(30, 30, 30, color)}${dot(30, 30, 12, paper)}${fill("M54 21H133V56H116V39H102V52H85V39H54Z", color)}</g>`;
const wave = (x, y, values) => values.map((v, i) => line(`M${x + i * 15} ${y - v}v${v * 2}`, 9)).join("");
const arrow = (y) => fill(`M155 ${y - 10}h40v-20l32 30-32 30v-20h-40Z`, orange);

// Each diagram shows a relationship from the story in a 360 × 360 drawing.
const diagrams = {
  "redis-linux-package-signing-key-rotation": [
    key(3, 137, ink), line("M35 210L96 123", 26, paper), line("M35 210L96 123", 14, orange),
    line("M148 167H180M210 61H180V273H210", 6), key(226, 31, orange), key(226, 243, orange),
    label("APT", 291, 128), label("RPM", 291, 340),
  ],
  "gemini-live-duplex-session-billing": [
    wave(15, 143, [12, 29, 62, 99, 52, 75, 31, 10]), line("M133 143H227", 7),
    wave(240, 143, [25, 52, 101, 80, 34, 68, 36, 9]),
    line("M15 257V285H345V257", 11, orange), label("Open session", 180, 334, 31),
  ],
  "windows-legacy-bios-boot-removal": [
    ...[22, 212].map(x => `<g transform="translate(${x} 94)">
      ${fill("M0 0H126V126H0Z")}${fill("M18 18H108V108H18Z", paper)}
      ${repeat(5, i => line(`M${15 + i * 24} -19v22m0 120v22M-19 ${15 + i * 24}h22m120 0h22`, 9))}</g>`),
    line("M58 130L112 184M112 130L58 184", 17, orange), line("M242 157L264 181L308 128", 16),
    label("BIOS", 85, 297, 36), label("UEFI", 275, 297, 36),
  ],
  "hcp-terraform-auto-apply-after-outage": [
    fill("M100 64H260A94 94 0 0 1 260 252H100A94 94 0 0 1 100 64"),
    dot(100, 158, 72, paper), line("M88 124V192M112 124V192", 15, orange),
    label("Auto-apply off", 180, 320, 32),
  ],
  "fly-io-sprites-2-cli-migration": [
    line("M15 52H345V147H15Z M15 213H345V308H15Z", 9),
    line("M39 80L60 100L39 120M39 240L60 260L39 280", 9),
    label("sprite", 151, 111, 38), line("M81 119L221 75", 9, orange),
    label("fly sprites", 206, 273, 36),
  ],
  "gemini-decision-2-confidence-thresholds": [
    line("M30 99H330M30 231H330", 5),
    ...[0, 1, 2, 3, 4, 5].flatMap(i => [
      dot(30 + i * 60, 99, [2, 3].includes(i) ? 24 : 8, [2, 3].includes(i) ? orange : ink),
      dot(30 + i * 60, 231, [0, 5].includes(i) ? 24 : 8, [0, 5].includes(i) ? orange : ink),
      label(String(i), 30 + i * 60, 309, 33),
    ]),
  ],
  "skydive-mac-chatgpt-codex-usage": [
    fill("M55 89A55 55 0 0 1 165 89V183A55 55 0 0 1 55 183Z"),
    line("M21 158V185A89 89 0 0 0 199 185V158M110 275V323M54 323H166", 13),
    line("M55 105H95M55 138H95M55 171H95", 9, paper),
    dot(267, 184, 84, orange), line("M267 130V184L307 205", 11, paper),
  ],
  "openai-enterprise-signals-output-per-user": [
    repeat(10, i => repeat(10, j => dot(36 + i * 32, 36 + j * 32, j === 0 ? 14 : 9, j === 0 ? orange : ink))),
    line("M12 28V12H348V28", 5, orange),
  ],
  "openrouter-token-usage-and-cost-2026": [
    repeat(3, i => page(8, 24 + 103 * i, 0.38)),
    line("M94 66H148V272H94M94 169H224", 8), arrow(169),
    fill("M242 106H350V245H242Z", orange),
    line("M263 141H329M263 174H329M263 207H303", 10, paper),
    label("Cache", 296, 293, 30),
  ],
  "go-project-ai-contributions-review": [
    page(35, 26, 1.19), dot(206, 201, 91), dot(206, 201, 77, paper),
    line("M268 264L342 338", 30), line("M162 198L195 231L249 174", 18, orange),
  ],
  "trace-act-id-ai-model-downloads": [
    line("M22 46H338V263H22Z", 11), dot(111, 122, 37),
    fill("M51 222A60 57 0 0 1 171 222Z"), line("M194 105H302M194 143H302M194 181H269", 11),
    dot(270, 267, 77, paper), dot(270, 267, 68, orange), line("M270 305V230M238 262L270 230L302 262", 12, paper),
  ],
  "go-openai-anthropic-sdk-binary-size": [
    page(10, 20, 0.6), page(10, 206, 0.6), line("M136 86H165V273H136M165 180H230", 8),
    fill("M204 64H350V296H204Z"), repeat(4, i => repeat(3, j =>
      fill(`M${225 + j * 38} ${92 + i * 49}h26v27h-26Z`, (i + j) % 2 ? paper : "#f2784b"))),
  ],
  "github-sponsors-manual-payout-bug": [
    page(15, 43), page(54, 78), dot(250, 218, 110, paper), dot(250, 218, 99, orange),
    fill("M201 152H299L299 177L262 218L299 259V284H201V259L238 218L201 177Z", paper),
    fill("M215 263L250 230L285 263Z", orange),
  ],
  "google-antigravity-cli-task-log-write-amplification": [
    line("M27 29H293V319H27Z", 11), line("M61 85H259M61 129H207M61 173H245M61 217H166", 14),
    line("M61 263H193", 14, orange), dot(288, 264, 65, orange),
    line("M252 264H324M288 228V300", 13, paper),
  ],
  "deepseek-v4-1-flash-1214": [
    line("M21 30H339V123H21Z", 10), label("deepseek-flash", 180, 87, 32),
    line("M180 128V181H84V224M180 181H276V224", 8),
    fill("M28 229H140V341H28Z"), fill("M220 229H332V341H220Z", orange),
    line("M48 285H120", 14, paper), line("M240 285H312M276 249V321", 14, paper),
  ],
  "gravity-linux-m4-macs-vulkan-1-4": [
    line("M15 44H345V267H15Z M180 267V315M101 319H259", 14),
    fill("M74 226L179 76L280 226Z", orange), fill("M179 76L179 226H280Z"),
    line("M179 76L152 176L280 226M74 226L152 176L179 226", 6, paper),
  ],
  "gpt-6-3-astra-launch": [
    page(15, 30, 0.69), page(224, 172, 0.69),
    line("M161 104H285V147M260 121L285 147L310 121", 10),
    line("M23 254L60 291L147 204", 19, orange),
  ],
  "cve-2026-146431-dropbear-ssh-ecdsa-timing-leak": [
    line("M16 39H344V135H16ZM16 225H344V321H16Z", 10),
    label("Dropbear", 180, 101, 40), label("libtomcrypt", 180, 286, 40),
    line("M180 138V222", 11, orange), dot(180, 180, 18, orange),
  ],
  "deterministic-bittorrent-infohashes-open-weight-models": [
    page(122, 14, 0.66), line("M180 163V202H78V235M180 202H282V235", 8),
    repeat(2, j => repeat(12, i => {
      const width = (i * 3 + j * 4) % 7 + 3;
      return line(`M${12 + i * 12 + 204 * j} 242v83`, width, j ? orange : ink);
    })),
  ],
  "alzheimers-cross-paper-image-duplication-audit": [
    ...[14, 203].map(x => repeat(5, i => repeat(6, j => {
      const match = (i === 2 || i === 3) && (j === 3 || j === 4);
      return dot(x + 10 + i * 29, 91 + j * 34, match ? 13 : ((x + i * 7 + j * 3) % 8 + 4), match ? orange : ink);
    }))),
    line("M65 181H127V249H65ZM254 181H316V249H254ZM127 215H254", 4, orange),
  ],
};

function documents(n, name) {
  const annotate = name && name.length <= 22;
  return [
    repeat(n, i => {
      const x = 180 + (i - (n - 1) / 2) * (300 / n), radius = Math.min(18, 125 / n);
      return dot(x, 43, radius, orange) + line(`M${x} ${43 + radius}V99H180V138`, 6);
    }),
    ...(annotate ? [page(117, 135, 0.72), label(name, 180, 349, Math.min(32, Math.floor(555 / name.length)))] : [page(99, 137, 0.92)]),
  ];
}

// Consider word breaks together so a short last line can borrow from its
// neighbor. Keep versions with their names when the column allows it.
export function newsCardHeadline(title) {
  const copy = title.replaceAll("`", "").trim().replace(/\s+/g, " ");
  if (!copy || copy.length > 68) throw new Error("News headline does not fit the sharing card.");
  const words = copy.split(" ");
  let best;
  function tryLines(start, lines) {
    if (start === words.length) {
      const lengths = lines.map(line => line.length);
      const longest = Math.max(...lengths);
      const size = Math.min(70, Math.floor(666 * bold.size / (bold.glyphs.A[6] * longest)));
      const awkward = lines.slice(1).filter((line, i) =>
        /^(?:\d+(?:\.\d+)*\s+[a-z]|(?:KB|MB|GB|TB|ms)\b)/.test(line) ||
        /\b(?:a|the|its|of|and|for|to|in)$/i.test(lines[i]) ||
        (/\b[A-Z][a-z]+$/.test(lines[i]) && /^[A-Z]{2,}\b/.test(line)));
      const score = size - (longest - Math.min(...lengths)) * 1.6 - awkward.length * 11 - lines.length;
      if (!best || score > best.score) best = { lines, size, score };
      return;
    }
    if (lines.length === 4) return;
    for (let i = start; i < words.length; i++) {
      const line = words.slice(start, i + 1).join(" ");
      if (line.length > 26) break;
      tryLines(i + 1, [...lines, line]);
    }
  }
  tryLines(0, []);
  // Even a single unbroken identifier can occupy the whole headline budget.
  return best ?? { lines: copy.match(/.{1,17}/gu), size: 65 };
}

const outsideAtlas = value => Array.from(value).some(c => !bold.glyphs[c] && c !== "’" && c !== "×");

async function loadType() {
  const atlas = await sharp(join(import.meta.dirname, "../music/musicbox/type.png"))
    .linear([0, 0, 0, 1], [23, 22, 20, 0]).raw().toBuffer({ resolveWithObject: true });
  const times = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="42" height="40">
    ${line("M10 9L32 31M10 31L32 9", 7)}</svg>`)).raw().toBuffer({ resolveWithObject: true });

  return async function text(value, x, baseline, size, anchor = "left", face = bold, fallback = false) {
    const advance = face.glyphs.A[6];
    const scale = size / face.size;
    const chars = Array.from(value);
    const width = chars.length * advance + 4, height = Math.ceil(face.size * 1.3);
    // For names outside the atlas, let Pango shape the whole line. Never
    // interpolate a headline into SVG or allow it to set markup attributes.
    if (fallback || outsideAtlas(value)) {
      const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      const { data, info } = await sharp({ text: { text: escaped, font: "monospace bold 72", rgba: true } })
        .resize(Math.round(width * scale), size, { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
      const left = anchor === "center" ? x - Math.round(info.width / 2) : x;
      return { input: data, left, top: baseline - Math.min(info.height, Math.round(size * 0.78)) };
    }
    const pixels = Buffer.alloc(width * height * 4);
    for (const [i, char] of chars.entries()) {
      // The atlas lacks the multiplication sign and curly apostrophe.
      // Raise a comma for the apostrophe and draw the product sign to fit.
      const sheet = char === "×" ? times : atlas;
      const [gx, gy, w, h, origin, top] = char === "×" ? [0, 0, 42, 40, 2, 38] : face.glyphs[char === "’" ? "," : char];
      const left = i * advance + 2 - origin;
      const y = face.size - top - (char === "’" ? Math.round(face.size * 0.55) : 0);
      for (let row = 0; row < h; row++) {
        const src = ((gy + row) * sheet.info.width + gx) * 4;
        sheet.data.copy(pixels, ((y + row) * width + left) * 4, src, src + w * 4);
      }
    }
    const w = Math.round(width * scale);
    const { data, info } = await sharp(pixels, { raw: { width, height, channels: 4 } }).resize(w).raw().toBuffer({ resolveWithObject: true });
    return { input: data, raw: info, left: Math.round(x - (anchor === "center" ? w / 2 : anchor === "right" ? w : 0)), top: baseline - size };
  };
}

const frame = `<rect width="1200" height="630" fill="${paper}"/>${line("M58 117H1142M58 515H1142", 2)}`;
const svg = drawing => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  ${frame}<g transform="translate(782 136)">${drawing.filter(d => typeof d === "string").join("")}</g></svg>`);

export async function writeNewsCards(outputDir, topics) {
  const seen = new Set();
  for (const { slug } of topics) {
    if (typeof slug !== "string" || slug.length > 76 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || seen.has(slug)) {
      throw new Error("Invalid or duplicate News card slug.");
    }
    seen.add(slug);
  }
  const dir = join(outputDir, "og");
  await mkdir(dir, { recursive: true });
  const text = await loadType();
  const mark = await sharp(join(import.meta.dirname, "../public/favicon.svg")).resize(72).png().toBuffer();
  const { meta } = JSON.parse(await readFile(join(import.meta.dirname, "../src/data/news.generated.json"), "utf8"));
  const masthead = [
    { input: mark, left: 47, top: 32 },
    await text(meta.title, 130, 81, 37),
    await text("vapor.town/news", 1142, 580, 26, "right", regular),
  ];
  async function write(topic) {
    const count = topic ? topic.sources.filter(s => s.channel === "primary").length : topics.length;
    const drawing = topic && Object.hasOwn(diagrams, topic.slug)
      ? diagrams[topic.slug] : documents(topic ? count : 3, topic?.primaryEntity?.trim());
    const { lines, size } = newsCardHeadline(topic?.title ?? meta.subtitle);
    const fallback = lines.some(outsideAtlas);
    const spacing = Math.round(size * 1.15);
    const y = Math.round(316 + size * 0.3 - (lines.length - 1) * spacing / 2);
    const kind = topic ? (count === 1 ? "primary source" : "primary sources") : (count === 1 ? "story" : "stories");
    const labels = await Promise.all([
      ...lines.map((value, i) => text(value, 56, y + i * spacing, size, "left", bold, fallback)),
      ...drawing.filter(d => typeof d !== "string").map(d => text(d.value, d.x + 782, d.y + 136, d.size, "center")),
      text(`${count} ${kind}`, 58, 580, 26, "left", regular),
    ]);
    const day = topic?.publishedAt ?? topics[0]?.publishedAt;
    if (day) labels.push(await text(date.format(new Date(day)) + " edition", 1142, 79, 26, "right", regular));
    const file = topic ? `news-${topic.slug}.png` : "vapor-news.png";
    await sharp(svg(drawing)).composite([...masthead, ...labels]).removeAlpha().png().toFile(join(dir, file));
  }
  const cards = [null, ...topics];
  for (let i = 0; i < cards.length; i += 4) await Promise.all(cards.slice(i, i + 4).map(write));
}
