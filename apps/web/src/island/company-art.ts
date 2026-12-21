// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Local, named assets only. Shared marks are pinned by Vapor UI, the other
// sources and licenses are listed in /world-data/logos/sources.txt.
const inks: Record<string, string> = {
  Cursor: "#26251e", Databricks: "#ff3621", Salesforce: "#00a1e0", Anthropic: "#d97757",
  Perplexity: "#20808d", Google: "#4285f4", Harvey: "#232323", NVIDIA: "#76b900",
  OpenAI: "#10a37f", "Scale AI": "#221a38", Exa: "#1644ff", "Thinking Machines Lab": "#cd3528",
  Twilio: "#f22f46", Meta: "#0866ff", AWS: "#ff9900", Notion: "#111111", Figma: "#a259ff",
  LinkedIn: "#0a66c2", Dropbox: "#0061ff", Asana: "#ff584a", Reddit: "#ff4500",
  GitHub: "#24292f", Cloudflare: "#f38020", Cognition: "#172431", Pinterest: "#e60023",
  Airbnb: "#ff5a5f", Adobe: "#eb1000", Sierra: "#004838", Uber: "#000000", "Y Combinator": "#ff6600",
  Abridge: "#ee6149", Discord: "#5865f2", Apple: "#212121", Netflix: "#e50914", Intel: "#0068b5",
  AMD: "#18181b", PayPal: "#003087", eBay: "#0064d2", Tesla: "#cc0000", Cisco: "#049fd9",
  Oracle: "#c74634", Yahoo: "#6001d2", Zoom: "#0b5cff",
};
const shared: Record<string,string> = {
  OpenAI: "openai", GitHub: "github", Cursor: "cursor", AWS: "aws", Reddit: "reddit",
  LinkedIn: "linkedin", "Y Combinator": "hackernews",
};
const lettering = new Set(["Harvey", "Thinking Machines Lab", "Cognition", "Sierra", "Abridge"]);
export const brand = (name: string) => inks[name] ?? "#334858";
export function artwork(name: string) {
  if (shared[name]) return "/marks/" + shared[name] + ".svg";
  if (!Object.hasOwn(inks, name) || lettering.has(name)) return;
  return "/world-data/logos/" + name.toLowerCase().replaceAll(" ", "-") + ".svg";
}
const cache = new Map<string,Promise<HTMLImageElement | undefined>>();
export function logo(name: string) {
  const src = artwork(name);
  if (!src) return Promise.resolve(undefined);
  if (!cache.has(src)) {
    const image = new Image();
    image.src = src;
    cache.set(src, image.decode().then(() => image, () => { cache.delete(src); return undefined; }));
  }
  return cache.get(src)!;
}

export function identity(name: string) {
  const mark = document.createElement("span");
  mark.className = "company-mark";
  mark.setAttribute("aria-hidden", "true");
  const fallback = () => {
    mark.replaceChildren();
    mark.style.background = brand(name);
    mark.dataset.initial = name[0]!;
  };
  const src = artwork(name);
  if (src) {
    const icon = new Image(18,18);
    icon.onerror = fallback;
    icon.alt = "";
    icon.src = src;
    mark.append(icon);
  } else fallback();
  return mark;
}

export function paintSign(ctx: CanvasRenderingContext2D, name: string, title: string, image?: HTMLImageElement) {
  ctx.save();
  ctx.scale(ctx.canvas.width / 384, ctx.canvas.height / 80);
  const color = brand(name);
  ctx.fillStyle = "#17232c";
  ctx.fillRect(0,0,384,80);
  ctx.fillStyle = "#fffcf7";
  ctx.fillRect(2,2,380,76);
  ctx.fillStyle = color;
  ctx.fillRect(2,70,380,8);
  const ratio = image ? image.naturalWidth / image.naturalHeight : 1;
  const wordmark = ratio > 2.2 && name === title;
  const w = image ? Math.min(wordmark ? 320 : 84, ratio * 52) : 0;
  const h = w / ratio;
  ctx.font = "bold 50px system-ui";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const gap = image && !wordmark ? 14 : 0;
  const textWidth = wordmark ? 0 : Math.min(350 - w - gap, ctx.measureText(title).width);
  const start = (384 - w - gap - textWidth) / 2;
  if (image) ctx.drawImage(image, start, 36 - h / 2, w, h);
  ctx.fillStyle = "#19212a";
  if (!wordmark) ctx.fillText(title, start + w + gap, 35, textWidth);
  ctx.restore();
}
