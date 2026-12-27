import { products } from './products.mjs';

// The frame around every page: head, header, and footer. One owner edits this file.
//
// A page is a file in pages/. Either a Markdown file with path, title, and description at the top,
// or a module that exports one object:
//
//   path         the address, such as '/docs'
//   title        the tab title. The home page's is used as it is. Others get ' · Vapor'
//   description  110 to 160 characters, for search results and shared links
//   body         HTML between the header and the footer
//   styles       optional CSS that only this page needs. It is placed in the page itself
//   script       optional address of one module script
//   full         true when the body sets its own widths. Otherwise it sits in the text column
//   facts        optional list of schema.org objects that tell search engines what the page is
//   listed       false keeps the page out of the site map and asks search engines to skip it
//
// Blog posts and the pages behind a sign-in use the same frame and may add:
//
//   tab          the whole tab title, where ' · Vapor' would be wrong
//   type         what a shared link says the page is: 'article' for a blog post
//   image        the address of the picture in a shared link, 1200 by 630 pixels
//   imageAlt     what that picture shows
//   more         HTML at the end of the head
//
// Keep this file free of Node's modules, because the Worker uses it too.

export const SITE = 'https://vapor.town';
export const REPO = 'https://github.com/vaportown/vapor';

// Whose site this is, for search engines. Google writes the name of WEBSITE above every result.
export const PUBLISHER = {
  '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'Vapor', url: SITE,
  logo: { '@type': 'ImageObject', url: `${SITE}/brand/vapor-mark-tile.svg` }, sameAs: ['https://github.com/vaportown'],
};
export const WEBSITE = { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Vapor', url: SITE, publisher: { '@id': PUBLISHER['@id'] } };

export const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const copyButton = (name = '', label = 'Copy') =>
  `<button type="button"${name ? ' aria-label="' + escape(name) + '"' : ''} data-copy><span data-copy-result="Selected"${label === 'Copy' ? '' : ' data-copy-original="' + escape(label) + '"'}><span>${escape(label)}</span></span></button>`;

// Someone with a screen reader hears the result. The stylesheet hides the buttons where scripts are off.
const COPY = `<script type="module">
const say = document.body.appendChild(document.createElement('p'));
say.className = 'unseen'; say.setAttribute('role', 'status');
for (const button of document.querySelectorAll('[data-copy]')) {
  const code = button.previousElementSibling;
  const label = button.querySelector('[data-copy-result] > span');
  const original = label.textContent;
  let timer;
  button.onclick = async () => {
    try { await navigator.clipboard.writeText(code.textContent); say.textContent = label.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(code); say.textContent = label.textContent = 'Selected'; }
    clearTimeout(timer);
    timer = setTimeout(() => { label.textContent = original; say.textContent = ''; }, 2000);
  };
}
</script>`;

/** The Vapor mark as one path, in a square of 100. */
export const MARK = 'M56.8 79.3C54.3 80.7 52.8 81.5 49.9 80.5 47.4 79.7 45.5 77.7 44.7 75.3 44.1 73.7 44 72 44.2 70.4 45.5 58.5 62 50.7 63.7 34.9 64.1 31.4 63.6 27.8 62 24.7 60.1 20.9 56.6 17.8 52.4 17.2 50.1 16.9 47.5 17.3 45.5 18.6 44.7 19.2 44 19.9 43.3 20.6 43.3 20.7 43.1 20.8 43.2 20.7 43.5 20.6 43.9 20.3 44.2 20.2 45.5 19.4 46.8 19 48.4 19.1 52.4 19.4 55.3 22.8 55.9 26.6 58.2 40.4 35.8 50 36.4 68.3 36.6 71.8 37.7 75.4 40 78.2 42.5 81.3 46.5 83.3 50.5 82.8 53.4 82.4 54.8 81.2 56.8 79.3ZM35.1 81.4C34.4 81.5 33.6 81.6 32.8 81.6 29.7 81.4 26.8 79.5 25.1 76.9 23.5 74.6 22.8 71.8 22.8 69 22.6 54.6 40.7 45.5 36 34.2 35.2 32.5 33.8 30.7 31.9 30.1 31.3 29.8 30.6 29.7 29.9 29.6 30.7 29.6 31.5 29.6 32.2 29.7 35.3 30.2 37.9 32.2 39.5 34.8 41.6 38.3 42 42.5 41.2 46.4 41.1 47.2 41 48.1 40.7 48.8 40.3 49.5 38.8 51.4 38.3 52.2 37.1 54.2 36 56.3 35.2 58.4 35 59.2 34.8 60 34.5 60.7 34.2 61.4 32.1 64.5 31.6 65.6 29.6 69.3 28.1 74 30.4 77.9 31 79 31.9 80 33 80.6 33.6 81 34.4 81.1 35.1 81.4ZM70.1 70.4C69.3 70.4 68.5 70.4 67.8 70.3 64.7 69.8 62.1 67.8 60.5 65.2 58.5 61.9 58 57.8 58.7 54 58.8 53.5 58.8 52.7 59 52.3 59.6 51.4 60.3 50.6 60.9 49.7 63.3 46.2 64.9 42.5 66 38.5 66.1 38.1 68.1 35 68.5 34.3 70.5 30.6 71.8 25.9 69.6 22.1 69 21 68.1 20 67 19.4 66.4 19 65.6 18.9 64.9 18.6 65.6 18.5 66.4 18.4 67.2 18.4 70.3 18.6 73.2 20.5 74.9 23.1 76.5 25.4 77.2 28.2 77.2 31 77.4 45.4 59.3 54.5 64 65.8 64.8 67.5 66.2 69.3 68.1 69.9 68.7 70.2 69.4 70.3 70.1 70.4Z';
function navigation(path) {
  const product = products.find(p => p.path === path || p.guide === path) ?? products[0];
  const { path: home, guide, repo, action = 'Install', setup = '#install' } = product;
  const destination = home === path && home !== '/' ? setup : home + setup;
  const nav = [['Docs', home === path ? guide : '/docs'], ['Blog', '/blog'], ['Pricing', '/pricing'], ['GitHub', 'https://github.com/vaportown/' + repo], [action, destination]];
  const license = product.mit ? product.name + ' is available under the MIT license.' : 'Vapor is free under FSL-1.1-MIT. Each release becomes MIT after two years.';
  return { nav, license };
}
const FOOT = [...products.map(p => [p.name, p.path]), ['Docs', '/docs'], ['Blog', '/blog'], ['Pricing', '/pricing'], ['Account', '/account'], ['Enterprise', '/pricing#contact'], ['Privacy', '/privacy']];
function productMenu(path) {
  const items = products.map(({ name, path: to, purpose }) =>
    `<a href="${to}"${to === path ? ' aria-current="page"' : ''}><span class="product-name">${name}</span><span>${purpose}</span></a>`);
  items.push('<a href="/pricing#hosted-field"><span class="product-name">Hosted Field</span><span>Search saved decisions on another computer</span></a>');
  return `<details class="products"><summary>Products</summary><div>${items.join('')}</div></details>`;
}
const menuDismiss = `<script type="module">
const menu = document.querySelector('.head .products');
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
});
menu.addEventListener('focusout', event => {
  if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
});
</script>`;
// Shows Ahrefs, which reports how people find the site, that the site is ours.
const AHREFS = '<meta name="ahrefs-site-verification" content="0b2f1724647b28877981e5fc6c95941684105959e8d6a489d5a1b71fb3656b2c">';
// What og/vapor.jpg shows. shots.mjs makes it from the home page.
const CARD = 'Vapor asks whether to allow a dry run of the key rotation script.';
const links = (list, here) => list.map(([name, to]) => `<a href="${to}"${to === here ? ' aria-current="page"' : ''}>${name}</a>`).join('\n');

export function layout({ path, title, description, body, styles, script, full = false, listed = true, tab, type = 'website', image = '/og/vapor.jpg', imageAlt = CARD, facts, more = '' }) {
  const { nav, license } = navigation(path);
  const address = SITE + path;
  const name = tab ?? (path === '/' ? title : `${title} · Vapor`);
  // Only the head is tidied. A blank line in the body may be part of a code sample.
  const head = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<meta name="description" content="${escape(description)}">
${listed ? `<link rel="canonical" href="${address}">` : '<meta name="robots" content="noindex">'}
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f3f2ee" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
<meta property="og:site_name" content="Vapor">
<meta property="og:title" content="${escape(name)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${address}">
<meta property="og:type" content="${type}">
<meta property="og:image" content="${SITE}${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/mono-3.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/sans-1.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
${styles ? `<style>${styles}</style>` : ''}
${script ? `<script type="module" src="${script}"></script>` : ''}
${path === '/' ? AHREFS : ''}
${facts ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': facts }).replaceAll('<', '\\u003c')}</script>` : ''}
${more}`.replace(/\n{2,}/g, '\n').trim();
  return `<!doctype html>
<html lang="en">
<head>
${head}
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<header class="page head"><a class="brand" href="/" aria-label="Vapor"><svg viewBox="22 16 56 68" aria-hidden="true"><path id="wisps" fill="currentColor" d="${MARK}"/></svg><span>Vapor</span></a><nav aria-label="Site">${productMenu(path)}${links(nav, path.startsWith('/blog/') ? '/blog' : path)}</nav></header>
<main id="main"${full ? '' : ' class="page prose"'}>
${body}
</main>
<footer class="page foot"><p>${license}</p><nav aria-label="More">${links(FOOT, path)}</nav></footer>
${listed ? menuDismiss : ''}${body.includes(' data-copy>') ? COPY : ''}</body>
</html>
`;
}
