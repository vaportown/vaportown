import { readFile } from 'node:fs/promises';
import { escape, PUBLISHER, SITE, WEBSITE } from '../layout.mjs';
import { posts } from './posts.mjs';

const root = SITE + '/blog';
const description = 'Read how Vapor handles Claude Code and Codex usage limits, what cached tokens cost, and why Git worktrees duplicate Rust builds.';
const date = day => new Date(day + 'T00:00:00Z');
const shown = day => date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const stamp = day => `<time datetime="${day}">${shown(day)}</time>`;
const alternates = `<link rel="alternate" type="application/rss+xml" title="Vapor Blog" href="/blog/rss.xml">
<link rel="alternate" type="application/atom+xml" title="Vapor Blog" href="/blog/atom.xml">`;
const rssLink = `<a class="feed" href="/blog/rss.xml"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="3" cy="13" r="1" fill="currentColor"/><path d="M2 8a6 6 0 0 1 6 6M2 3a11 11 0 0 1 11 11"/></svg>RSS</a>`;
const arrow = '<svg aria-hidden="true" class="arrow" width="21" height="17" viewBox="0 0 21 17"><path d="M1 8.5H19M12 1.5l7 7-7 7" stroke="currentColor" fill="none" stroke-width="1.7"/></svg>';

// spec[ref session.switch.no-stale-stop]
// The illustration follows the lead essay’s example.
const example = `<div class="cover" aria-hidden="true">
<div class="pane"><div class="chrome"><i></i>Rex</div>
<div class="log"><div>Claude A <span>· usage limit</span></div>
<div class="event"><b>+</b> Preparing Claude B</div>
<div class="output">PASS <span>double-submit.test</span></div>
<div class="rule">Staying with Claude A</div>
<div><b>&gt;</b> Show the diff<span class="cursor"></span></div></div></div></div>`;

function index(items, styles) {
  const [lead, ...rest] = items;
  const updated = items.map(post => post.updated).sort().at(-1);
  const body = `<div class="page journal">
<header class="mast"><h1>Blog</h1>${rssLink}</header>
<a class="feature" href="${lead.path}">
<div><div class="kicker">${escape(lead.topic)} · ${stamp(lead.published)}</div>
<h2>${escape(lead.title)}</h2><p>${escape(lead.description)}</p><span class="read">Read the essay ${arrow}</span></div>
${example}
</a>
${rest.map(post => `<a class="entry" href="${post.path}">
<div class="kicker">${escape(post.topic)}<span> ${stamp(post.published)}</span></div>
<div><h2>${escape(post.title)}</h2><p>${escape(post.description)}</p></div>${arrow}</a>`).join('\n')}
</div>`;
  const markdown = ['# Vapor Blog', description, '[RSS](/blog/rss.xml) · [Atom](/blog/atom.xml)',
    ...items.map(post => `## [${post.title}](${post.path})\n\n${shown(post.published)} · ${post.topic}\n\n${post.description}`)].join('\n\n');
  return {
    path: '/blog', title: 'Blog', description, updated, image: '/og/blog.jpg', imageAlt: 'Engineering essays from Vapor', full: true, body, markdown, styles,
    more: alternates + '\n<link rel="alternate" type="text/markdown" href="/blog.md">',
    facts: [PUBLISHER, WEBSITE, { '@type': 'Blog', name: 'Vapor Blog', description, url: root, publisher: PUBLISHER,
      blogPost: items.map(({ title, path }) => ({ '@type': 'BlogPosting', headline: title, url: SITE + path })) }],
  };
}

function essay(post, reader, styles) {
  const { title, path, published, updated, copy, topic, description } = post;
  const url = SITE + path;
  const image = '/og/blog-' + post.slug + '.jpg';
  const html = reader.parse(copy);
  const sections = [...html.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)];
  const note = `Drafted with AI and reviewed by ${post.reviewer}.`;
  const body = `<article class="page essay">
<header><div class="kicker"><a href="/blog">Blog</a> / ${escape(topic)}</div>
<h1>${escape(title)}</h1>
<p class="byline"><span>Vapor · ${stamp(published)}</span> <span>Updated ${stamp(updated)}</span></p></header>
<div class="prose">${html}</div>
<nav aria-label="In this essay">
${sections.map(([, id, label]) => `<a href="#${id}">${label}</a>`).join('\n')}
<a class="source" href="${path}.md">Markdown</a></nav>
<footer><p>${escape(note)}</p><div><a href="/blog">All essays</a>${rssLink}</div></footer></article>`;
  const markdown = `# ${title}\n\nVapor · ${shown(published)} · Updated ${shown(updated)}\n\n${copy}\n\n${note}\n\n[All essays](/blog)`;
  return {
    path, title, topic, description, updated, body, markdown, styles, type: 'article', full: true,
    image, imageAlt: title + ' · Vapor Blog',
    more: alternates + `\n<link rel="alternate" type="text/markdown" href="${path}.md">
<meta property="article:published_time" content="${published}">
<meta property="article:modified_time" content="${updated}">`,
    facts: [PUBLISHER, { '@type': 'BlogPosting', headline: title, description, url, mainEntityOfPage: url,
      author: PUBLISHER, publisher: PUBLISHER, datePublished: published, dateModified: updated, articleSection: topic,
      inLanguage: 'en', image: SITE + image,
      isPartOf: { '@type': 'Blog', url: root, name: 'Vapor Blog' },
      encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: url + '.md' } }],
  };
}

function feeds(items) {
  const entries = items.toSorted((a, b) => b.published.localeCompare(a.published));
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const rss = xml + `<rss version="2.0"><channel>
<title>Vapor Blog</title><link>${root}</link><description>${escape(description)}</description>
${entries.map(post => `<item><title>${escape(post.title)}</title><link>${SITE + post.path}</link>
<guid>${SITE + post.path}</guid><pubDate>${date(post.published).toUTCString()}</pubDate>
<description>${escape(post.description)}</description></item>`).join('\n')}
</channel></rss>\n`;
  const atom = xml + `<feed xmlns="http://www.w3.org/2005/Atom">
<title>Vapor Blog</title><id>${root}</id><author><name>Vapor</name></author>
<link href="${root}/atom.xml" rel="self"/><link href="${root}"/>
<updated>${date(items.map(p => p.updated).sort().at(-1)).toISOString()}</updated>
${entries.map(post => `<entry><title>${escape(post.title)}</title><id>${SITE + post.path}</id><link href="${SITE + post.path}"/>
<published>${date(post.published).toISOString()}</published><updated>${date(post.updated).toISOString()}</updated>
<summary>${escape(post.description)}</summary></entry>`).join('\n')}
</feed>\n`;
  return { 'rss.xml': rss, 'feed.xml': rss, 'atom.xml': atom };
}

export async function blog(reader) {
  const styles = await readFile(new URL('blog.css', import.meta.url), 'utf8');
  const items = await Promise.all(posts.map(async post => {
    const source = await readFile(new URL(post.slug + '.md', import.meta.url), 'utf8');
    const top = /^# (.+)\n\n(.+)\n\n(.+)\n\n/.exec(source);
    if (!top) throw new Error(post.slug + ' needs a title, topic, and description');
    const [, title, topic, description] = top;
    return { ...post, title, topic, description, path: '/blog/' + post.slug, copy: source.slice(top[0].length).trim() };
  }));
  return { pages: [index(items, styles), ...items.map(item => essay(item, reader, styles))], feeds: feeds(items) };
}
