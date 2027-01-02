// Builds the site into dist/ with no framework. Run: node apps/site/build.mjs
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { build as bundle, transform } from 'esbuild';
import { blog } from './blog/build.mjs';
import { cards } from './blog/cards.mjs';
import { printCoral } from './coral/prints.mjs';
import sharp from 'sharp';
import { layer, overlay, pictured, themes, widths } from './terminal/capture.mjs';
import { marked } from 'marked';
import { products, manualLinks } from './products.mjs';
import { stage } from './figures/stage.mjs';
import { sampleBoard } from './figures/field-board.mjs';
import { examplePage } from './figures/examples.mjs';
import { code } from './code.mjs';
import { escape, layout, MARK, PUBLISHER, SITE } from './layout.mjs';

const here = import.meta.dirname;
const showcase = await readFile(join(here, 'figures/showcase.css'), 'utf8');
const codeStyles = await readFile(join(here, 'code.css'), 'utf8');
const manualStyles = await readFile(join(here, 'manual.css'), 'utf8');
const slug = (html) => plain(html).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const reader = marked.use({ renderer: {
  /** A heading may name its own id: `## Usage {#usage}`. */
  heading({ tokens, depth }) {
    const text = this.parser.parseInline(tokens); const own = /\s*\{#([\w-]+)\}\s*$/.exec(text);
    const shown = own ? text.slice(0, own.index) : text;
    return `<h${depth} id="${own ? own[1] : slug(shown)}">${shown}</h${depth}>\n`;
  },
  code({ text, lang }) {
    return code(text, lang || 'text') + '\n';
  },
} });

async function load(name) {
  const file = join(here, 'pages', name);
  if (name.endsWith('.mjs')) return [(await import(pathToFileURL(file))).default].flat();
  const text = await readFile(file, 'utf8');
  const top = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!top) throw new Error(`${name} needs path, title, and description between two lines of ---`);
  const page = Object.fromEntries(top[1].split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const markdown = text.slice(top[0].length);
  if (page.example) {
    const demo = examplePage(page, markdown, text => reader.parse(text));
    const manual = guide(demo.body, { ...page, styles: demo.styles });
    return [{ ...page, ...manual, listed: page.listed !== 'false', markdown: demo.markdown, body: demo.intro + manual.body }];
  }
  const body = reader.parse(markdown);
  const manual = page.path === '/docs' || page.path.startsWith('/docs/');
  if (page.schema === 'TechArticle') {
    const url = SITE + page.path;
    page.type = 'article';
    page.facts = [{
      '@type': page.schema, headline: page.title, description: page.description, url,
      mainEntityOfPage: url, inLanguage: 'en', publisher: PUBLISHER,
      encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: url + '.md' },
    }];
    page.more = '<link rel="alternate" type="text/markdown" href="' + page.path + '.md">';
  }
  return [{ ...page, listed: page.listed !== 'false', markdown, ...(manual ? guide(body, page) : { body }) }];
}

// One heading supplies the link, its label, and the destination. Without
// scripts, the list stays between the introduction and the first step.
function guide(body, { path, styles = '' }) {
  const sections = [...body.matchAll(/<h2 id="([^"]+)">(.+?)<\/h2>/g)];
  if (!sections.length) return { body };
  const intro = body.slice(0, sections[0].index);
  const headings = sections.map(([, id, title]) => ({ id, label: plain(title).trim() }));
  const links = headings.map(({ id, label }) => `<a href="#${id}">${escape(label)}</a>`);
  return {
    full: true, script: '/contents.js', styles: manualStyles + styles,
    index: headings.map(({ id, label }) => `- [${label}](${SITE}${path}#${id})`).join('\n'),
    body: `${path.startsWith('/docs') ? `<nav class="manual-nav page" aria-label="Product documentation">${manualLinks(path)}</nav>` : ''}<div class="page manual">
<div class="prose intro">${intro}</div>
<nav class="contents" aria-label="On this page">
<div class="find-section" hidden>
<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>
<input type="search" aria-label="Find a section" placeholder="Find a section" aria-controls="sections">
</div>
<div id="sections">${links.join('\n')}</div>
<span class="matches" role="status"></span>
</nav>
<div class="prose chapters">${body.slice(sections[0].index)}</div>
</div>`,
  };
}

/** The text of HTML that this site wrote, without its `tags`. A `<` in our text is always `&lt;`, so one that is left over comes from a broken tag. */
export function plain(html, tags = /<button\b[\s\S]*?<\/button>|<[^>]+>/) {
  const text = html.split(tags).join('');
  const left = text.indexOf('<');
  if (left >= 0) throw new Error(`This tag is broken: ${text.slice(left, left + 60)}`);
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&amp;/g, '&');
}

/** The page as text for llms-full.txt. A page written in HTML gives its headings, paragraphs, lists, and commands, and the middle one of its screens. */
export function words({ title, markdown, body, index, path = '/' }) {
  if (markdown) {
    // A link needs its page address in the combined file. Keep code verbatim.
    const text = markdown.split(/(```[\s\S]*?```|`[^`]*`)/).map((part, i) => i % 2 ? part : part
      .replace(/ ?<(a|span) id="[^"]*"><\/\1>| \{#[\w-]+\}$/gm, '')
      .replace(/\]\(([#/][^\s)]*)\)/g, (_, link) => '](' + new URL(link, SITE + path).href + ')')
    ).join('').trim();
    return index ? text.replace(/^## /m, () => `${index}\n\n## `) : text;
  }
  const found = [...body.matchAll(/<(h[1-3]|p|li|pre)\b([^>]*)>([\s\S]*?)<\/\1>/g)].filter(([, , has]) => !/\b(hidden|small|large)\b/.test(has));
  const lines = found.map(([, tag, , html]) => {
    if (tag === 'pre') return '```\n' + plain(html).replace(/^\s*\n|\s+$/g, '') + '\n```';
    const text = plain(html).replace(/\s+/g, ' ').trim();
    return tag === 'li' ? `- ${text}` : tag === 'p' ? text : `${'#'.repeat(Number(tag[1]))} ${text}`;
  });
  return (/<h1\b/.test(body) ? '' : `# ${title}\n\n`) + lines.join('\n\n');
}

/** Builds every page into `out`. Returns the pages, their HTML by address, and what is wrong with them. */
export async function build(out = join(here, 'dist')) {
  const problems = [];
  const pages = (await Promise.all((await readdir(join(here, 'pages'))).filter((n) => /\.(mjs|md)$/.test(n)).sort().map(load))).flat();
  const journal = await blog(reader);
  pages.push(...journal.pages);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(join(here, 'public'), out, { recursive: true });
  await cp(join(here, '../../LICENSE'), join(out, 'LICENSE.txt'));
  await printCoral(out);
  // Pack the terminal's PNG rows into a transparent layer for the browser.
  await mkdir(join(out, 'terminal'));
  for (const name of pictured) {
    for (const width of widths) for (const theme of themes) {
      const source = await readFile(layer(name, width, theme));
      // A small palette keeps edges sharp without introducing color noise around the grid.
      const indexed = await sharp(source).png({ palette: true, colours: 256, dither: 0, effort: 4 }).toBuffer();
      await sharp(indexed).webp({ lossless: true, effort: 6 }).toFile(join(out, overlay(name, width, theme)));
    }
  }
  // Render the public sample with the same records as the static download.
  await bundle({
    entryPoints: [join(here, 'figures/field-browser.jsx')], outfile: join(out, 'field-browser.js'),
    jsx: 'automatic', jsxImportSource: 'preact', alias: { react: 'preact/compat' },
    bundle: true, minify: true, format: 'esm', charset: 'utf8',
  });
  const board = sampleBoard();
  await writeFile(join(out, 'field-sample.json'), JSON.stringify({ entries: board.entries, more: false }));
  const sampleStyles = await Promise.all([
    readFile(new URL(import.meta.resolve('@vaportown/ui/search-select.css')), 'utf8'),
    readFile(join(here, '../web/src/routes/FieldReader.css'), 'utf8'),
    readFile(join(here, 'figures/field-sample.css'), 'utf8'),
  ]);
  const markdownPath = path => (path === '/' ? '/index' : path) + '.md';
  const guides = [];
  for (const page of pages) {
    const product = products.find(p => p.path === page.path);
    const manual = page.path === '/docs' || page.path.startsWith('/docs/');
    if (product) {
      const { name, os, repo, guide } = product;
      page.facts = [...(page.facts ?? []).filter(item => item['@type'] !== 'SoftwareApplication'), {
        '@type': 'SoftwareApplication', name, url: SITE + page.path, description: page.description,
        operatingSystem: os, applicationCategory: 'DeveloperApplication',
        sameAs: 'https://github.com/vaportown/' + repo + (page.path === '/field' ? '/tree/main/crates/vapor-field' : ''),
        subjectOf: { '@type': 'TechArticle', url: SITE + guide },
      }];
    }
    if (page.markdown && !page.more?.includes('text/markdown')) {
      page.more = (page.more ?? '') + `<link rel="alternate" type="text/markdown" href="${markdownPath(page.path)}">`;
    }
    if ((manual || product) && page.path !== '/') {
      page.image = '/og/' + page.path.slice(1).replaceAll('/', '-') + '.jpg';
      page.imageAlt = page.title + ' with the Vapor mark';
      guides.push({ ...page, topic: 'vapor.town' + (manual ? '/docs' : page.path), brand: manual ? 'Vapor docs' : 'Vapor' });
    }
  }
  const pricing = pages.find(page => page.path === '/pricing');
  pricing.image = '/og/pricing.jpg';
  pricing.imageAlt = 'Vapor is free to use';
  await cards(out, [...journal.pages, ...guides, ...pages.filter(p => p.card), {
    ...pricing, title: 'Vapor is free to use', topic: 'vapor.town/pricing', brand: 'Vapor',
  }]);
  await writeFile(join(out, 'stage.svg'), stage);
  await cp(join(here, '../web/public/studio-icons/browser.svg'), join(out, 'browser.svg'));
  // Keep the shared Vapor UI label in the first stylesheet. The Music guide
  // has its own frame and also loads the standalone copy from public/.
  // Vendor web/copy-label.css from vaportown/vapor-ui at b49fa493.
  const styles = await Promise.all(['styles.css', 'public/vapor-copy-label.css'].map(file => readFile(join(here, file), 'utf8')));
  const site = await transform(styles.join('\n'), { loader: 'css', minifyWhitespace: true });
  await writeFile(join(out, 'site.css'), site.code);
  await writeFile(join(out, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="8 8 84 84"><rect x="8" y="8" width="84" height="84" rx="20" fill="#141414"/><path fill="#f2f0ec" d="${MARK}"/></svg>\n`);
  await cp(join(here, 'ripple'), join(out, 'ripple'), { recursive: true, filter: (from) => !/\.test\.|README/.test(from) }).catch(() => {});

  // Keep both device previews in the initial HTML, within the first-visit budget.
  for (const name of ['header.js', 'coral.js', 'ripple/ripple.js', 'story.js', 'contents.js']) {
    const file = join(out, name);
    const script = await transform(await readFile(file, 'utf8'), { minify: true, format: 'esm', charset: 'utf8' });
    await writeFile(file, script.code);
  }

  await mkdir(join(out, 'blog'), { recursive: true });
  for (const [name, text] of Object.entries(journal.feeds)) await writeFile(join(out, 'blog', name), text);

  const html = new Map();
  for (const page of pages) {
    const styles = page.path === '/' ? (await transform(page.styles, { loader: 'css', minifyWhitespace: true })).code : page.styles;
    const demo = page.example ? showcase : '';
    const sample = page.path === '/field' ? sampleStyles.join('\n') : '';
    const syntax = page.body.includes('<code class="language-') ? codeStyles : '';
    const text = layout({ ...page, styles: syntax + demo + styles + sample }); html.set(page.path, text);
    const file = join(out, page.path === '/' ? 'index.html' : `${page.path}.html`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
    if (page.feed) {
      await mkdir(join(out, page.path), { recursive: true });
      await writeFile(join(out, page.path, 'rss.xml'), page.feed);
    }
    if (page.markdown) await writeFile(join(out, markdownPath(page.path)), `${words(page)}\n`);
    if (page.listed !== false && !(page.description?.length >= 110 && page.description.length <= 160)) problems.push(`${page.path}: the description has ${page.description?.length ?? 0} characters, not 110 to 160`);
  }

  // Every link on the site must lead somewhere: to a page here, a part of a page, a file, or an address that the Worker answers.
  const files = new Set((await readdir(out, { recursive: true })).map((f) => '/' + f));
  const elsewhere = /^\/(account|device|music|install\.sh|og|brand|examples|api|models\/terminal-bench\.json)(\/|$|\.)/;
  for (const [path, text] of html) {
    if (text.includes('\u2014')) problems.push(`${path}: has an em dash`);
    for (const [, to] of text.matchAll(/(?:href|src|action)="([^"]+)"/g)) {
      const at = new URL(to, SITE + path); if (at.origin !== SITE) continue;
      const page = html.get(at.pathname);
      if (page ? at.hash && !page.includes(`id="${at.hash.slice(1)}"`) : !files.has(at.pathname) && !elsewhere.test(at.pathname)) problems.push(`${path}: ${to} leads nowhere`);
    }
  }

  const listed = pages.filter((p) => p.listed !== false).sort((a, b) => (a.path === '/' ? -1 : b.path === '/' ? 1 : 0));
  const summary = listed[0]?.description ?? '';
  await writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `<url><loc>${SITE}${p.path}</loc>${p.updated ? `<lastmod>${p.updated}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  await writeFile(join(out, 'llms.txt'), `# Vapor\n\n> ${summary}\n\n${listed.map((p) => `- [${p.title}](${SITE}${p.markdown ? markdownPath(p.path) : p.path}): ${p.description}`).join('\n')}\n`);
  await writeFile(join(out, 'llms-full.txt'), `# Vapor\n\n> ${summary}\n\n${listed.map((p) => `Source: ${SITE}${p.path}\n\n${words(p)}`).join('\n\n---\n\n')}\n`);
  return { pages, html, problems };
}

if (process.argv[1] === import.meta.filename) {
  const { pages, problems } = await build(process.env.OUT);
  console.log(`${pages.length} pages: ${pages.map((p) => p.path).join(' ')}`);
  if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
}
