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
//   listed       false keeps the page out of the site map and asks search engines to skip it

export const SITE = 'https://vapor.town';
export const REPO = 'https://github.com/vaportown/vapor';

export const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const NAV = [['Docs', '/docs'], ['GitHub', REPO], ['Install', '/#install']];
const FOOT = [['Docs', '/docs'], ['Vapor Browser', '/browser'], ['Enterprise', '/pricing#contact'], ['Privacy', '/privacy'], ['GitHub', REPO]];
const links = (list, here) => list.map(([name, to]) => `<a href="${to}"${to === here ? ' aria-current="page"' : ''}>${name}</a>`).join('\n');

export const header = (here) => `<header class="head"><a class="brand" href="/">Vapor</a><nav aria-label="Site">${links(NAV, here)}</nav></header>`;

export function layout({ path, title, description, body, styles, script, full = false, listed = true }) {
  const address = SITE + (path === '/' ? '/' : path);
  const name = path === '/' ? title : `${title} · Vapor`;
  // Only the head is tidied. A blank line in the body may be part of a code sample.
  const head = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<meta name="description" content="${escape(description)}">
${listed ? `<link rel="canonical" href="${address}">` : '<meta name="robots" content="noindex">'}
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f3f2ee" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
<meta property="og:title" content="${escape(name)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${address}">
<meta property="og:type" content="website">
<meta property="og:image" content="${SITE}/og/vapor-default.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/OpenMonoNerd-Bold-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/IBMPlexSans-Regular-Latin1.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
${styles ? `<style>${styles}</style>` : ''}
${script ? `<script type="module" src="${script}"></script>` : ''}`.replace(/\n{2,}/g, '\n').trim();
  return `<!doctype html>
<html lang="en">
<head>
${head}
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
${full ? '' : header(path) + '\n'}<main id="main"${full ? '' : ' class="column prose"'}>
${body}
</main>
<footer class="foot"><span>Free under FSL-1.1-MIT. Each release becomes MIT after two years.</span><nav aria-label="More">${links(FOOT, path)}</nav></footer>
</body>
</html>
`;
}
