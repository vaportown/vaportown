import { readFile } from 'node:fs/promises';
import { marked } from 'marked';
import { entries } from '../changelog/entries.mjs';
import { escape, MARK, PUBLISHER, SITE, WEBSITE } from '../layout.mjs';
import { products } from '../products.mjs';

const root = '/changelog';
const label = 'Vapor changelog';
const description = 'Browse release notes for Vapor and its tools. Filter by product to see what changed, which version shipped it, and how to try it.';
const feed = root + '/rss.xml';
const more = `<link rel="alternate" type="application/rss+xml" title="${label}" href="${feed}">`;
const styles = await readFile(new URL('../changelog/styles.css', import.meta.url), 'utf8');
const catalog = new Map(products.map(product => [product.path.slice(1) || 'cli', product]));
catalog.set('mac', { name: 'Vapor for Mac', repo: 'vapor-mac' });
const icons = {
  cli: `<path transform="scale(.2)" stroke="none" fill="currentColor" d="${MARK}"/>`,
  browser: '<circle cx="10" cy="10" r="8"/><ellipse cx="10" cy="10" rx="3.5" ry="8"/><path d="M2 10h16"/>',
  field: '<path d="m10 2 8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4"/>',
  grid: '<path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z"/>',
  trail: '<path d="M2 16h16M4 12V8m6 4V3m6 9V6"/>',
  mac: '<rect x="2" y="3" width="16" height="11" rx="2"/><path d="M10 14v3m-4 0h8"/>',
};
const icon = drawing => `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${drawing}</svg>`;
const date = day => `<time datetime="${day}">${new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })}</time>`;
const slugs = new Set();
const notes = entries.toSorted((a, b) => b.released.localeCompare(a.released)).map(entry => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) || slugs.has(entry.slug)) {
    throw new Error('Expected a unique changelog slug for ' + entry.title);
  }
  slugs.add(entry.slug);
  const { name, repo } = catalog.get(entry.product);
  const path = root + '/' + entry.slug;
  // The Mac desktop app ships with Vapor. Older companion releases stay in vapor-mac.
  const desktop = entry.desktopBuild !== undefined;
  const repository = `https://github.com/vaportown/${desktop ? 'vapor' : repo}`;
  const version = 'v' + encodeURIComponent(entry.version);
  const tag = desktop ? `desktop-${version}-${entry.desktopBuild}` : version;
  const release = `${repository}/releases/tag/${tag}`;
  const license = `${repository}/blob/${tag}/LICENSE`;
  return { ...entry, name, release, license, path, url: SITE + path, updated: entry.updated ?? entry.published };
});

function badge({ product, name, version }) {
  return `<span class="edition"><span class="badge ${product}">${icon(icons[product])}${name}${product === 'cli' ? ' CLI' : ''}</span><span>v${escape(version)}</span></span>`;
}

function evidence({ image, limit }, html) {
  if (image) return html
    ? `<figure class="capture ${image.frame ?? ''}"><img src="${image.src}" alt="${escape(image.alt)}" loading="lazy" width="${image.width}" height="${image.height}"></figure>`
    : `![${image.alt}](${SITE + image.src})`;
  if (limit) {
    const amount = `Up to ${limit.value} ${limit.unit}`;
    return html ? `<p class="limit"><strong>${escape(amount)}</strong> ${escape(limit.scope)}</p>`
      : `**${amount}** ${limit.scope}.`;
  }
  return '';
}

function details(note, index) {
  const { guide, action, release, path, title } = note;
  return `<div class="explanation"><p>${marked.parseInline(note.detail)}</p>
${index && note.image?.pageOnly ? '' : evidence(note, true)}
<div class="sources"><a href="${guide}">${escape(action)}</a>
<a href="${release}">GitHub release</a>
${index ? `<a href="${path}" aria-label="Release page for ${escape(title)}">Release page ${icon('<path d="M5 15 15 5M6 5h9v9"/>')}</a>` : `<a href="${path}.md">Markdown</a>`}</div></div>`;
}

function row(note) {
  return `<details class="change" data-product="${note.product}">
<summary>${badge(note)}
<span class="headline">${escape(note.title)}</span>
<span class="lead">${escape(note.summary)}</span>
<span class="toggle" aria-hidden="true"></span></summary>
${details(note, true)}</details>`;
}

function index() {
  const used = [...new Set(notes.map(note => note.product))].sort();
  const filters = ['all', ...used].map(key => {
    const title = key === 'all' ? 'All products' : key === 'cli' ? 'CLI' : catalog.get(key).name.replace(/^Vapor (for )?/, '');
    return `<label><input type="radio" name="product" value="${key}"${key === 'all' ? ' checked' : ''}>${title}</label>`;
  });
  // Hide empty dates along with their notes. The filter and disclosure work without JavaScript.
  const rules = used.map(key => {
    const scope = `.changes:has(input[value="${key}"]:checked)`;
    const match = `[data-product="${key}"]`;
    return `${scope} .day:not(:has(${match})), ${scope} .change:not(${match}) { display:none; }`;
  });
  const groups = Object.entries(Object.groupBy(notes, note => note.released));
  const body = `<div class="page changes">
<header><h1>Changelog</h1><a href="${feed}">${icon('<circle cx="4" cy="16" r="1" fill="currentColor"/><path d="M3 9a8 8 0 0 1 8 8M3 3a14 14 0 0 1 14 14"/>')}RSS</a></header>
<div class="filters" role="radiogroup" aria-label="Filter by product">${filters.join('')}</div>
${groups.map(([day, items]) => `<section class="day"><h2>${date(day)}</h2>
<div>${items.map(row).join('\n')}</div></section>`).join('\n')}
</div>`;
  const markdown = ['# ' + label, '[RSS](' + feed + ')', ...notes.map(n =>
    `## [${n.title}](${n.path})\n\n${n.released} · ${n.name} · v${n.version}\n\n${n.summary}`)].join('\n\n');
  const items = notes.map((n, i) => ({ '@type': 'ListItem', position: i + 1, name: n.title, url: n.url }));
  return {
    path: root, title: 'Changelog', description, body, markdown, more, full: true, feed: rss,
    styles: styles + rules.join('\n'), updated: notes.map(n => n.updated).sort().at(-1),
    card: true, brand: 'Vapor', topic: 'vapor.town/changelog', image: '/og/changelog.jpg', imageAlt: 'Changelog with the Vapor mark',
    facts: [PUBLISHER, WEBSITE, { '@type': 'CollectionPage', name: label, description, url: SITE + root,
      mainEntity: { '@type': 'ItemList', itemListElement: items } }],
  };
}

function page(note) {
  const { path, name, release, released, published, updated, url, title, summary, version, guide, action } = note;
  const image = '/og/changelog-' + note.slug + '.jpg';
  const body = `<article class="page release">
<a class="back" href="${root}">${icon('<path d="M17 10H3m6-6-6 6 6 6"/>')} Changelog</a>
<div class="when">${badge(note)}${date(released)}</div>
<h1>${escape(title)}</h1><p class="lead">${escape(summary)}</p>
${details(note, false)}</article>`;
  const markdown = ['# ' + title, `${released} · ${name} · [v${version}](${release})`, summary, note.detail,
    evidence(note, false), `[${action}](${guide}) · [All releases](${root})`].filter(Boolean).join('\n\n');
  return {
    path, title, tab: title + ' · ' + name, description: summary, updated, body, markdown, styles, full: true,
    releaseLicense: note.license,
    card: true, image, imageAlt: title + ' with the Vapor mark', type: 'article', brand: name, topic: 'vapor.town/changelog',
    more: `${more}
<meta property="article:published_time" content="${published}">
<meta property="article:modified_time" content="${updated}">`,
    facts: [PUBLISHER, { '@type': 'Article', headline: title, description: summary, url, mainEntityOfPage: url,
      datePublished: published, dateModified: updated, publisher: PUBLISHER, author: PUBLISHER, image: SITE + image,
      about: { '@type': 'SoftwareApplication', name, softwareVersion: version, releaseNotes: release, datePublished: released },
      isPartOf: { '@type': 'CollectionPage', name: label, url: SITE + root },
      encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: url + '.md' } }],
  };
}

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${label}</title><link>${SITE + root}</link><description>${escape(description)}</description>
${notes.map(n => `<item><title>${escape(n.name)} · v${escape(n.version)} · ${escape(n.title)}</title>
<link>${n.url}</link><guid>${n.url}</guid><pubDate>${new Date(n.published).toUTCString()}</pubDate>
<category>${escape(n.name)}</category><description>${escape(n.summary)}</description></item>`).join('\n')}
</channel></rss>
`;

export default [index(), ...notes.map(page)];
