// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createServer } from 'node:http';
import { tsImport } from 'tsx/esm/api';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../apps/web/dist/client', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/rss+xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
const { default: worker } = await tsImport('../apps/web/src/worker.ts', import.meta.url);
const ASSETS = {
  async fetch(input, init) {
    const request = new Request(input, init);
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    let file = resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + sep)) return new Response(null, { status: 403 });
    try {
      if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
      const info = await stat(file);
      return new Response(request.method === 'HEAD' ? null : await readFile(file), {
        headers: {
          'content-type': types[extname(file)] ?? 'application/octet-stream',
          'content-length': String(info.size),
        },
      });
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      return new Response(null, { status: 404 });
    }
  },
};
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://127.0.0.1:${server.address().port}`);
    const { pathname } = url;
    if (pathname.startsWith('/api/')) {
      if (pathname.endsWith('.svg')) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="24" role="img" aria-label="Vapor badge"><rect width="220" height="24" rx="4" fill="#141414"/><text x="12" y="16" fill="#f2f2f0" font-family="monospace" font-size="11">vapor.town · badge</text></svg>';
        response.writeHead(200, { 'content-type': 'image/svg+xml; charset=utf-8' }).end(svg); return;
      }
      const body = pathname === '/api/auth/session' ? { authenticated: false, authMode: 'live', user: null, session: null, passkeys: [] } : { status: 'ok', service: 'vaportown' };
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body)); return;
    }
    const result = await worker.fetch(new Request(url, { method: request.method, headers: request.headers }), { ASSETS });
    const body = result.body ? Buffer.from(await result.arrayBuffer()) : undefined;
    response.writeHead(result.status, Object.fromEntries(result.headers)).end(body);
  } catch { response.writeHead(500).end(); }
});
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => console.log(`VAPOR_JOURNEY_URL=http://127.0.0.1:${server.address().port}`));
const stop = () => server.close(() => process.exit(0));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
