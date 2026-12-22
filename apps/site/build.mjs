// Builds the site into dist/ with no framework. Run: node apps/site/build.mjs
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { marked } from 'marked';
import { layout, SITE } from './layout.mjs';

const here = import.meta.dirname;
const out = process.env.OUT ?? join(here, 'dist');
const problems = [];
const slug = (text) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A heading may name its own id: `## Usage {#usage}`. */
const reader = marked.use({ renderer: { heading({ tokens, depth }) {
  const text = this.parser.parseInline(tokens); const own = /\s*\{#([\w-]+)\}\s*$/.exec(text);
  const shown = own ? text.slice(0, own.index) : text;
  return `<h${depth} id="${own ? own[1] : slug(shown)}">${shown}</h${depth}>\n`;
} } });

async function load(name) {
  const file = join(here, 'pages', name);
  if (name.endsWith('.mjs')) return [(await import(pathToFileURL(file))).default].flat();
  const text = await readFile(file, 'utf8');
  const top = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!top) throw new Error(`${name} needs path, title, and description between two lines of ---`);
  const page = Object.fromEntries(top[1].split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const markdown = text.slice(top[0].length);
  return [{ ...page, listed: page.listed !== 'false', markdown, body: reader.parse(markdown) }];
}

const pages = (await Promise.all((await readdir(join(here, 'pages'))).filter((n) => /\.(mjs|md)$/.test(n)).sort().map(load))).flat();
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(here, 'public'), out, { recursive: true });
await cp(join(here, 'styles.css'), join(out, 'site.css'));
await cp(join(here, 'ripple'), join(out, 'ripple'), { recursive: true, filter: (from) => !/\.test\.|README/.test(from) }).catch(() => {});

const html = new Map();
for (const page of pages) {
  const text = layout(page); html.set(page.path, text);
  const file = join(out, page.path === '/' ? 'index.html' : `${page.path}.html`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  if (page.markdown) await writeFile(join(out, `${page.path}.md`), page.markdown.replace(/ \{#[\w-]+\}$/gm, ''));
  if (page.listed !== false && !(page.description?.length >= 110 && page.description.length <= 160)) problems.push(`${page.path}: the description has ${page.description?.length ?? 0} characters, not 110 to 160`);
}

// Every link on the site must lead somewhere: to a page here, a part of a page, a file, or an address that the Worker answers.
const files = new Set((await readdir(out, { recursive: true })).map((f) => '/' + f));
const elsewhere = /^\/(account|device|music|install\.sh|og|brand|api|models\/terminal-bench\.json)(\/|$|\.)/;
for (const [path, text] of html) {
  if (text.includes('\u2014')) problems.push(`${path}: has an em dash`);
  for (const [, to] of text.matchAll(/(?:href|src|action)="([^"]+)"/g)) {
    const at = new URL(to, SITE + path); if (at.origin !== SITE) continue;
    const page = html.get(at.pathname);
    if (page ? at.hash && !page.includes(`id="${at.hash.slice(1)}"`) : !files.has(at.pathname) && !elsewhere.test(at.pathname)) problems.push(`${path}: ${to} leads nowhere`);
  }
}

const listed = pages.filter((p) => p.listed !== false);
await writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `<url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);
await writeFile(join(out, 'llms.txt'), `# Vapor\n\n> ${pages.find((p) => p.path === '/')?.description ?? ''}\n\n${listed.map((p) => `- [${p.title}](${SITE}${p.path}${p.markdown ? '.md' : ''}): ${p.description}`).join('\n')}\n`);
console.log(`${pages.length} pages: ${pages.map((p) => p.path).join(' ')}`);
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
