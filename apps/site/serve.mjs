// Serves dist/ on this computer only. Run: node apps/site/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.avif': 'image/avif', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
export function serve(port = 0, root = join(import.meta.dirname, 'dist')) {
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    for (const name of path === '/' ? ['/index.html'] : [path, `${path}.html`, '/404.html']) {
      const body = await readFile(join(root, name)).catch(() => null);
      if (body) return void response.writeHead(name === '/404.html' ? 404 : 200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' }).end(body);
    }
    response.writeHead(404).end('Not found\n');
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() })));
}
if (process.argv[1] === import.meta.filename) console.log((await serve(Number(process.argv[2] ?? 4321))).url);
