// The page for addresses that never existed and for pages that were removed. Owner: the lane `addresses`.
// The Worker picks one by address and sends it with status 404 or 410. It never writes the path into it.
const links = 'Go to the <a href="/">home page</a>, the <a href="/docs">docs</a>, the <a href="/blog">blog</a>, or <a href="https://github.com/vaportown/vapor">GitHub</a>.';
const page = (path, title, sentence) => ({ path, title, description: '', listed: false, interactive: false, body: `<h1>${title}</h1><p>${sentence} ${links}</p>` });

export default [
  page('/404', 'This page isn’t here', 'It may have been removed.'),
  page('/removed', 'This page was removed', 'It isn’t coming back at this address.'),
  page('/workflows-ended', 'Workflows have ended', 'This page was removed with them.'),
];
